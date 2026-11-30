# INFORME TÉCNICO — Diagnóstico real en producción: OpenCode, FreeLLMAPI y Vireonix

**Fecha:** 11 nov 2026 · **Entorno:** SkateDS 15.14.2 en OuiHeberg #75383
(`/home/container/skateds/`, contenedor solo-SFTP, sin shell) ·
**Núcleo IA:** NucleoIA 0.1.1 en producción.
**Alcance:** diagnóstico con pruebas reales de solo lectura. **Cero cambios en
producción, cero reinicios, cero instalaciones, LibraryDS y NucleoIA intactos.**

> **Limitación de acceso, declarada por adelantado:** el contenedor de OuiHeberg
> **no admite ejecución remota** (SSH solo SFTP: `exec request failed on channel
> 0`, comprobado en fases anteriores) y el SFTP va en *chroot* a
> `/home/container`. Por tanto **no se ha podido** ejecutar `ps`, `lsof`,
> `netstat`, `which`, `df`, `node -v`, ni listar `/usr/bin`, `/usr/local/bin`,
> `/opt`… Todo lo que sigue se basa en (a) listados SFTP reales del árbol
> visible, (b) ficheros de estado y registro que la propia aplicación escribe
> desde dentro del contenedor, (c) el código desplegado (idéntico al local,
> SHA-256 verificado), y (d) peticiones reales de diagnóstico hechas desde el
> Mac **sin credenciales y con Prompt mínimo**. Donde no hay prueba, se dice
> «no comprobable» en vez de suponer.

---

## A. OpenCode

| Pregunta | Respuesta | Evidencia |
|---|---|---|
| **Instalado** | **NO** (en todo el árbol visible; y el propio SkateDS no lo encuentra) | Listados SFTP de `/`, `/.local`, `/.local/bin`, `/.local/lib`, `/.local/share`, `/.config`, `/.opencode`, `/skateds`, `/skateds/bin`, `/skateds/motor`, `/skateds/js`, `/skateds/datos` (11 nov 18:59) |
| **Ubicación real** | no existe ninguna. Lo más cercano: `/.local/bin/` contiene **solo** `yt-dlp` (162 B, envoltorio pip) | `ls -la /.local/bin` |
| **Versión** | no aplicable (no hay binario) | — |
| **Proceso activo** | **no comprobable** (sin shell). Sí es concluyente que **no puede haber API**: sin binario, `opencode api` no se lanza | código + panel |
| **API activa** | **NO** | panel: `opencode::` caída |
| **Persistencia** | no aplicable | — |
| **Motivo exacto del error** | `opencode_binario()` no encuentra el ejecutable | ver abajo |
| **Versión que SkateDS espera** | cliente oficial `opencode` / `opencode-cli`; comando `opencode api GET /api/model` (y reserva `opencode models`) | `servidor.py:2115`, `2203-2240` |

**La comprobación exacta que emite «no hay cliente de OpenCode en este equipo»**
(`servidor.py:2115` → `2225`):

1. `shutil.which("opencode")` y `shutil.which("opencode-cli")` sobre el `PATH`
   **del proceso** (el que le da el panel al arrancar `app.py`).
2. Si no, busca en la ruta del **escritorio de macOS**
   (`~/Library/Application Support/ai.opencode.desktop/cli/*/opencode-cli`,
   versión más nueva primero, con permiso de ejecución).
3. Si nada de eso existe → `descubrir_opencode()` apunta
   `"error": "no hay cliente de OpenCode en este equipo"`, catálogo vacío y la
   fuente aparece como **caída** en el panel.

**Evidencia de producción (estado que ve el panel), `datos/ia_tiempo_real.json`:**

```
modelos."opencode::"  estado=caida  causa="no hay cliente de OpenCode en este equipo"
                      añadido=2026-11-09 01:45   caidaDesde=2026-11-09 01:45
                      ultimaComprobacion=2026-11-11 18:50
```

(las marcas de 18:50 de hoy = el panel se abrió/refrescó; la escritura la hace
`ia_tiempo_registrar` desde `/api/admin/ia/tiempo/comprobar`).

**Lo que SÍ se puede afirmar y lo que no:**
- **Afirmado con prueba:** no hay `opencode` en el árbol visible del contenedor
  (ni en `~/.local/bin`, ni en `skateds/bin/`, ni en `~/.config/opencode/
  —no existe—`), y la comprobación que importa (el `shutil.which` del proceso)
  falla en producción.
- **No comprobable:** si existiera una instalación de sistema
  (`/usr/local/bin/opencode`, `/opt/…`): el *chroot* del SFTP la oculta. La
  única prueba autoritativa es la que hace la app, y dice que no está. Queda
  anotado como hueco de evidencia, **no** como duda abierta: si el binario
  estuviera en el `PATH` del proceso, el panel no marcaría la caída.

**Nota importante (no confundir):** `nucleo_ia/adaptadores/opencode_cli.py` es
el **adaptador** (copia fiel del mismo camino CLI); no es una instalación de
OpenCode. Y `OpenAI`/`opencode`/`freellmapi`/modelos como `stepfun-ai/step-5-preview`
son cosas distintas: NVIDIA sí funciona (19 llamadas OK el 10/11 en
`uso_ia.jsonl`, panel «operativa»).

---

## B. FreeLLMAPI

| Pregunta | Respuesta | Evidencia |
|---|---|---|
| **Instalado en producción** | **NO** (no hay proceso ni paquete; y falta la credencial) | listados SFTP + estado |
| **Ubicación real** | ninguna en el contenedor. El router **sí** vive en el Mac: `FreeLLMAPI.app` (PID 587) escuchando en `127.0.0.1:31415` | `lsof` en el Mac |
| **Proceso activo** | en producción **no comprobable**; lo que sí está probado es que **la app ni siquiera llega a intentar la conexión** (ver motivo exacto) | código + estado |
| **Puerto / endpoint** | configurado `ia.freellmapi_url = http://127.0.0.1:31415/v1/chat/completions` (leído de `datos/config.json` real) | config de producción |
| **Modelos disponibles** | **no demostrable hoy**: el catálogo se pide con token y el token no existe en producción. En el Mac, con la unified key correcta, el informe anterior midió **303 modelos** | `INFORME-FREELLMAPI-OUIHEBERG.md` |
| **Comunicación desde SkateDS** | **falla antes de salir a la red** | ver motivo |
| **Motivo exacto del error** | **falta `datos/freellmapi.token`**; el mensaje de «router no disponible» es una consecuencia, no una causa | ver abajo |

**Dos fallos distintos, y el segundo es un falso diagnóstico del panel:**

1. **Token ausente (causa real, probada).** `datos/` de producción **no contiene
   `freellmapi.token`** (listado SFTP completo de 23 ficheros de `datos/` + 2 de
   `bin/`). El cortacircuito lo dice literalmente
   (`datos/ia_estado_fuentes.json`):

   ```
   freellmapi: clase=auth  motivo="no hay token de FreeLLMAPI (falta freellmapi.token)"
               ultima_comprobacion=2026-11-11 18:54   ultimo_ok=0.0
   ```

2. **«router no disponible en http://127.0.0.1:31415/…» (etiqueta equívoca).**
   El panel lo saca de `ia_freellmapi_modelos()` (`servidor.py:1899-1913`), que
   **devuelve lista vacía sin hacer ninguna petición** cuando falta el token:

   ```python
   token = ia_freellmapi_token(); base = ia_freellmapi_raiz()
   if not token or not base:
       IA_FLM_CATALOGO.update({"t": ahora, "modelos": []}); return []
   ```

   Es decir: **hoy nadie ha podido probar si algo escucha en el 31415 del
   contenedor**, porque todas las sondas piden el token antes de conectar. El
   mensaje del panel mezcla «sin credencial» con «router caído».

**Compatibilidad de la API: correcta.** El router habla OpenAI-compatible
(`/v1/chat/completions`, `/v1/models`); SkateDS mide con `GET <raíz>/v1/models`
(timeout 6-8 s) y genera con `POST ia_freellmapi_base()` + `Authorization:
Bearer <token>` — exactamente lo que el router espera (`INFORME-FREELLMAPI…`:
«unified API key», 401 sin token, 200 con ella).

**Hallazgo adicional (la credencial local también está caducada).** El token que
hay en el proyecto (`MusicDetectStudio/freellmapi.token`, 59 B, formato
`freellmapi-` + 48 hex) **es rechazado por el router que corre hoy en el Mac**:
`GET /v1/models` con ese token → **HTTP 401 `{"error":{"message":"Invalid API
key"}}`** (probado hoy, 11 nov 19:20, sin modificar nada). La unified key del
router se ha regenerado desde que se guardó ese fichero; para eso existe
`despliegue-pi/local_freellmapi/seed-unified-key.mjs` («alinea la clave
unificada del router con el token que SkateDS ya usa»).

**Node en el contenedor: NO COMPROBABLE, y ninguna función que lo usa está
desplegada.** El servidor de FreeLLMAPI exige Node ≥20.18 <25 (`.nvmrc: 22`,
`Dockerfile: node:24.22.1`). En el contenedor no se puede verificar (chroot).
Lo que sí está probado: **`herramientas/` no existe en producción** (así lo
dice el propio servicio: `descubrimiento_estado.json` → «falta
herramientas/descubridor.py»), y `RUTA_COMPUTO = <BASE>/herramientas/
computo_analisis.js` tampoco existe; el código devuelve 500 «falta el arnés de
cómputo» **antes** de comprobar `shutil.which("node")`. O sea: ninguna ruta que
dependa de Node se ha ejercitado nunca en producción.

---

## C. Vireonix (tercera incidencia)

| Pregunta | Respuesta | Evidencia |
|---|---|---|
| **Configuración real** | `VIREONIX_URL = https://vireonix.ai/v1/chat/completions`, modelo **`auto`**, **sin credencial ninguna** | `servidor.py:618`, `6751-6755`, `6793-6795` |
| **Endpoint / método / auth** | POST JSON; cabeceras `Content-Type`, `Accept`, **`User-Agent: SkateDS-IA/1.3`**; **sin `Authorization`**. Host permitido por la allowlist (`HOSTS_IA`) | código |
| **¿Existe la credencial?** | **No existe ni se usa**: no hay fichero de clave de Vireonix en `datos/` (listado completo) y el código no manda ninguna | listado + código |
| **¿El 403 es del proveedor, de permisos, del modelo, del endpoint o de la petición?** | **del proveedor, y solo para el tráfico del contenedor**. La petición de SkateDS es correcta (réplica exacta → 200) | diagnósticos abajo |
| **¿`auto` resuelve bien el modelo?** | **SÍ** | ver abajo |
| **Estado real** | caída desde 11/11 08:36; última comprobación 11/11 18:54; operativa desde 09/11 14:39 | `ia_tiempo_real.json` |

**Pruebas reales de diagnóstico (desde el Mac, sin credenciales, Prompt «hi»):**

| # | Petición | Resultado |
|---|---|---|
| 1 | **Réplica exacta** de SkateDS (UA `SkateDS-IA/1.3`, `model: auto`) | **HTTP 200** (respuesta real) |
| 2 | Igual con `model: openai/gpt-oss-20b` | HTTP 502 «temporarily unavailable» |
| 3 | Igual con User-Agent de navegador | HTTP 200 |
| 4 | **Sin cabecera `User-Agent`** | **HTTP 403** con **exactamente** el mensaje de producción: `The request could not be completed. Please check your request and try again.` |
| 5 | Sin campo `model` (auto por defecto) | HTTP 200 |
| 6 | `max_tokens=12000` + system largo + user largo | HTTP 200 |
| 7 | Ráfaga de 10 peticiones idénticas | 6× 200 · 4× 502 · **0× 403** |
| 8 | `GET /v1/models` | **200**, catálogo público: `auto` = «Automatically selects the best available model…» |
| 9 | `GET /models` (sin `/v1`) | 404 |

**Conclusiones con evidencia:**

1. **La petición que construye SkateDS es correcta.** La réplica exacta funciona
   (varias veces). No es el endpoint, ni el método, ni el cuerpo, ni
   `max_tokens`, ni la longitud del contexto, ni la ausencia de credencial.
2. **`auto` resuelve correctamente.** El propio `/v1/models` documenta `auto`
   como «selección automática del mejor modelo» y las respuestas vuelven con
   `"model":"auto"` y contenido real. No hay que cambiar el modelo.
3. **El 403 de producción no se reproduce desde el Mac** (0 de 12+ intentos),
   mientras que desde el contenedor sí aparece (2 veces el 10/11 y hoy 18:54).
   **Causa: rechazo por origen** — el borde de Vireonix bloquea/limita la IP de
   salida compartida del contenedor. No es un problema de credencial (no hay),
   ni de configuración, ni de nuestra petición. La conectividad del contenedor
   está bien: recibe respuestas HTTP reales de Vireonix (403/502 son HTTP, no
   fallos de red).
4. **El proveedor además es intermitente para todo el mundo**: 502
   «temporarily unavailable» en 4 de 10 peticiones idénticas desde el Mac, y 7
   de 11 intentos históricos en producción. Eso explica que Vireonix funcionara
   el 10/11 a las 07:03 y cayera después.
5. **Defecto de diagnóstico encontrado (integración):** `ia_clasificar_http(403)`
   devuelve clase **`auth`** («la credencial fue rechazada») para un proveedor
   que **no usa credencial**: el panel acusa a una clave inexistente. El 403
   real es del borde del proveedor por IP de origen. El 502 sí está bien
   clasificado (`servidor`).

---

## D. Diagnóstico de integración (por qué falla cada uno, y en qué punto exacto)

```
Petición «auto» de un usuario
        │
        ▼
orquestador_seleccionar(catálogo)  ── catálogo = descubiertos + fijos
        │
        ├── OpenCode (descubierto)  ✗ FALLA EN descubrir_opencode()
        │      └─ opencode_binario() = "" → "no hay cliente de OpenCode"
        │         (no llega a la red: no hay executable que lanzar)
        │
        ├── FreeLLMAPI (fijo)        ✗ FALLA EN ia_freellmapi_token()
        │      └─ sin datos/freellmapi.token → "sin token" y, por el
        │         return anticipado de ia_freellmapi_modelos(), el panel
        │         dice "router no disponible" SIN haber conectado nunca
        │
        ├── Groq (fijo)              ✓ clave subida (INC-008), panel operativa
        ├── NVIDIA (descubierto)     ✓ operativa, 19 llamadas OK el 10/11
        └── Vireonix (fijo)          ✗ LA PETICIÓN SALE BIEN y el proveedor
               └─ responde 403 por IP de origen → clase "auth" (equívoca:
                  no hay credencial que rechazar)
```

- **OpenCode: falla en el descubrimiento del binario**, antes de cualquier red.
  La integración es correcta (habla el protocolo oficial `opencode api`); falta
  el executable.
- **FreeLLMAPI: falla en la credencial**, antes de cualquier red. La
  configuración (`127.0.0.1:31415`) es la correcta *si* el router corre dentro
  del contenedor; hoy no corre y no se puede probar sin token.
- **Vireonix: falla en el proveedor** (origen), no en SkateDS. SkateDS construye
  la petición bien y la envía; Vireonix la rechaza.
- **Ninguno de los tres es un error del adaptador de NucleoIA**: los tres usan
  caminos probados; el adaptador `OpenAICompat` de NucleoIA (con UA de
  navegador) es incluso más conservador que el camino propio de SkateDS.

---

## E. Trabajo anterior recuperable (nada descartado)

| Pieza | Dónde está | Para qué sirve |
|---|---|---|
| Informe OpenCode (Opción A/B, precedente rclone, datos del binario) | `docs/INFORME-OPENCODE-PUENTE-API.md` | plan de implantación |
| Informe FreeLLMAPI (arquitectura, engines, 303 modelos, 200 en 0,58 s) | `docs/INFORME-FREELLMAPI-OUIHEBERG.md` | requisitos y pruebas |
| **`rclone` ELF x86-64 funcionando en producción** | `/skateds/bin/rclone` (85 MB) | **precedente**: se puede subir y ejecutar un binario Linux desde `skateds/bin/` |
| Envoltorio CLI en `~/.local/bin` (`yt-dlp`, shebang `/usr/local/bin/python3.13`) | `/.local/bin/yt-dlp` | precedente de binario en el PATH del contenedor y prueba de que existe `/usr/local/bin` |
| App OpenCode de macOS + CLI | `/Applications/OpenCode.app`, `~/.opencode/bin/opencode`, `~/.config/opencode/` | referencia del cliente y su configuración |
| App FreeLLMAPI de macOS (**295 MB**, router incluido) + router **en marcha hoy** | `/Applications/FreeLLMAPI.app`, PID 587 en `127.0.0.1:31415` | fuente del servidor Node y del catálogo (303 modelos con la unified key correcta) |
| Andamiaje de despliegue del router | `despliegue-pi/local_freellmapi/` (`Dockerfile`, `run.sh`, `launcher.mjs`, `bootstrap-gen.mjs`, `seed-unified-key.mjs`, `config.yaml`) | empaquetado y **resincronización de la unified key** |
| Token de FreeLLMAPI (59 B, formato correcto) | `MusicDetectStudio/freellmapi.token` | credencial, **hoy caducada** (401 en el router) |
| Paquete npm del CLI `freellmapi` (0.8.1 y 0.8.2) | `~/.npm/_npx/*/node_modules/freellmapi` | configurar agentes; **no** es el router (no sirve para el servidor) |
| Binario Linux de OpenCode | release `anomalyco/opencode` **v1.19.5** (28 oct 2026): `opencode-linux-x64.tar.gz` **76,0 MB** (también `-musl` y `-baseline`) | lo que habría que subir |
| NucleoIA 0.1.1 + adaptadores | `nucleo_ia/` en producción | mismo código que ejecuta SkateDS |

---

## F. Solución propuesta (coste 0, sin servicios externos, sin depender del Mac)

### F.1 Vireonix — no hace falta cambiar nada nuestro; es cuestión del proveedor
- SkateDS ya manda la petición correcta y **ya recupera solo** (502 → pausa de
  90 s; 403 → pausa de 600 s; el orquestador sigue con Groq/NVIDIA). Mantener
  Vireonix **como fuente de respaldo** con esa reevaluación automática.
- Como el borde de Vireonix es sensible a la petición (sin `User-Agent` da el
  403 exacto), conviene **seguir mandando una UA explícita** — ya se hace
  (`SkateDS-IA/1.3`).
- Si se quiere dejar de ver el 403, las vías son: (a) pedir a Vireonix el
  desbloqueo/allowlist de la IP de salida de OuiHeberg (ellos deciden), o (b)
  darle una clave/permiso si la ofrecen. **No hay nada que arreglar en nuestro
  código** salvo la clasificación del error (ver F.4).

### F.2 OpenCode — Opción A (la del informe anterior, con datos actualizados)
1. Descargar en el Mac `opencode-linux-x64.tar.gz` (**76,0 MB**, v1.19.5;
   variante `-baseline` si la CPU del contenedor no tiene AVX2).
2. Subirlo por SFTP a `/skateds/bin/opencode` + `chmod 755` (mismo sitio y
   mismo mecanismo que `rclone`, que funciona).
3. **Un cambio de código, mínimo y honesto**: añadir a `opencode_binario()` una
   rama más que mire en `BASE/bin/opencode` (hoy solo mira el `PATH` y una ruta
   de macOS que en Linux no existe).
4. Subir versión, reiniciar **desde OuiPanel** y comprobar en el panel: con el
   binario presente, la propia app ejecuta `opencode api GET /api/model` y el
   catálogo de OpenCode aparece (esa es la prueba de ejecución real, ya que no
   hay shell).
5. Persistencia: `skateds/bin/` es almacenamiento persistente (rclone lleva ahí
   desde el 10 nov). `opencode api` levanta solo su `serve --service` en
   127.0.0.1 cuando hace falta, así que no hay que mantener ningún proceso.
6. Antes de subir, verificar en el panel/registro que la ejecución de binarios
   ELF glibc funciona (con rclone ya está demostrado) y **el espacio en disco**
   (hueco: sin `df`; ~200 MB descomprimido).

### F.3 FreeLLMAPI — dos incógnitas que hay que resolver en este orden
1. **¿Hay Node ≥20.18 en el contenedor?** (hoy no comprobable). Si no: subir por
   SFTP una distribución oficial de **Node LTS** a `skateds/bin/node` (~25 MB,
   coste 0) y comprobar que arranca.
2. **Servidor + datos:** subir el servidor (`dist/` + `node_modules`, ~383 MB
   con `better-sqlite3` y `sharp` nativos para linux-x64; sacarlos de
   `FreeLLMAPI.app` con `npx asar extract`). Verificar **espacio en disco**
   (hueco: sin `df`).
3. **Arranque persistente sin shell:** como no hay systemd ni SSH, el mecanismo
   es el que ya prevé el informe: `app.py` lanza el router con
   `subprocess.Popen` (env `PORT=31415 HOST=127.0.0.1`) **antes** de ceder el
   mando a `servidor.py`, con fichero de bloqueo/pid y log en `datos/`. Cambio
   de `app.py` = nueva versión + autorización + reinicio.
4. **Credencial:** regenerar la unified key del router y **resincronizarla** con
   `seed-unified-key.mjs` al fichero `datos/freellmapi.token` (el que hay está
   caducado: 401). Subirlo con 0600.
5. **Prueba final, sin coste:** `POST /api/admin/ia/comprobar
   {"fuente":"freellmapi"}` → debe decir «router local responde y el token
   vale» (así se verificó en el informe anterior con el puerto 31999).

### F.4 Dos correcciones de diagnóstico que no cambian comportamiento
- **Clasificación del 403 de Vireonix:** hoy 403 → clase `auth` («la
  credencial fue rechazada») en un proveedor sin credencial. Conviene una clase
  propia («el proveedor rechaza la petición por origen») para que el panel deje
  de acusar a una clave que no existe. Es cambio de código → versión + autorización.
- **Mensaje de FreeLLMAPI:** que el panel distinga «sin token» de «router no
  responde» (hoy el segundo texto aparece incluso cuando aún no se ha intentado
  conectar). También cambio de código → versión + autorización.

---

## G. Acciones pendientes de autorización (NO ejecutadas)

| # | Acción | Qué requiere | Estado |
|---|---|---|---|
| 1 | Descargar `opencode-linux-x64.tar.gz` (76 MB) en el Mac | red, disco | **pendiente** |
| 2 | Subir `/skateds/bin/opencode` + chmod 755 | SFTP + autorización | **pendiente** |
| 3 | Añadir la rama `BASE/bin/opencode` a `opencode_binario()` | cambio de código, versión nueva, **reinicio** | **pendiente** |
| 4 | Subir Node LTS a `skateds/bin/node` (si no existe) | SFTP + autorización | **pendiente** |
| 5 | Extraer y subir el servidor FreeLLMAPI (`dist/` + `node_modules`, ~400 MB) | SFTP + espacio (por verificar) | **pendiente** |
| 6 | Modificar `app.py` para lanzar el router con `Popen` (persistencia sin shell) | cambio de código, versión nueva, **reinicio** | **pendiente** |
| 7 | Resincronizar la unified key y subir `datos/freellmapi.token` (0600) | credencial real + SFTP | **pendiente** |
| 8 | Correcciones de diagnóstico F.4 (clase del 403, mensaje de FreeLLMAPI) | cambio de código, versión nueva, **reinicio** | **pendiente** |
| 9 | Comprobaciones desde el panel (IA en tiempo real, «Probar generación real mínima», catálogo) | tu cuenta admin | **pendiente** |

**Ninguna de estas acciones se ha ejecutado.** No se ha instalado, transferido,
modificado ni reiniciado nada; no se ha tocado LibraryDS ni NucleoIA; los tres
proveedores siguen dados de alta y **ninguno se ha eliminado, desactivado ni
sustituido**.

---

## H. Resumen de una línea por proveedor

- **OpenCode:** no está instalado y SkateDS lo detecta bien (falla en
  `opencode_binario()`); la solución es subir el binario Linux (76 MB) a
  `skateds/bin/` y añadir una rama de búsqueda.
- **FreeLLMAPI:** falta la credencial (`datos/freellmapi.token`) y no hay router
  en el contenedor; la del Mac funciona pero su clave actual ya no coincide con
  el token guardado; hace falta Node en el contenedor y arranque desde `app.py`.
- **Vireonix:** nuestra petición es correcta y `auto` resuelve bien; el 403 lo
  produce el borde de Vireonix **solo para la IP de salida del contenedor**
  (nunca se reproduce desde otras IPs), con 502 intermitentes para todos.
