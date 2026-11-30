# Arquitectura de IA, permisos, registro y límites — SkateDS v15.10.1

**Fecha:** 10 de noviembre de 2026
**Qué cambia:** la IA pasa de «solo administrador» a «usuarios autorizados», con un control único, permiso individual, registro completo, límites y avisos. Todo decidido en el servidor.

---

## 1. Dónde se usa la IA en SkateDS (inventario verificado en el código)

Tres puertas, todas por el mismo endpoint `POST /api/ia`:

| # | Pantalla | Función del cliente | Qué hace | Qué manda al servidor |
|---|---|---|---|---|
| 1 | **Validación** (caja «Explicación de la IA») | `MDS.motores.ia.explicarValidacion()` (`js/app.js:16224`) | Explica en español el resultado que **ya dio la regla**. Nunca decide ni juzga: es texto aparte | `tarea: "explicacion"` |
| 2 | **Coreografía / Mapa de energía** (propuestas) | `MDS.motores.ia.proponer()` (`js/app.js:19239`) | Pide ideas de elementos y devuelve JSON que se pinta junto a las heurísticas | `tarea: "coreografia"` |
| 3 | **Compositor música → visual** | `llamarIA()` (`js/compositor-ui.js`) | Interpreta la descripción escrita para generar la composición | `tarea: "compositor"` |

Y una cosa que **no** usa IA, a propósito: el análisis de **clima, mood y palabras clave** de Música (`MDS.motores.ia.concepto()`) es un **léxico local determinista**. Funciona al instante, sin red y sin coste. Decisión: **no se sustituye por IA**; añadir una llamada remota a algo que ya resuelve bien en local sería gastar latencia y cuota sin mejora demostrable. Si en el futuro se quiere comprensión semántica adicional, el motor local seguirá siendo la base y la IA sería un extra que, si falla, no inutiliza nada.

**No hay más llamadas a IA**: no hay hilos en segundo plano ni rutas ocultas (comprobado buscando `api/ia`, `motores.ia.` y `fetch(` en todo `js/`).

---

## 2. La puerta: una sola comprobación, en el servidor

`_api_ia()` (en `servidor.py`) es el único paso. Comprueba, **en este orden** y antes de gastar una sola llamada al proveedor:

1. **Sesión válida** (identidad, no un nombre de pantalla).
2. **Interruptor global** (`ia_global_activa` en `config.json`).
3. **Permiso individual** del usuario (`datos/ia_usuarios.json`).
4. **Rol y función:** sin cuenta identificada no hay a quién aplicar límites ni a quién bloquear → las **sesiones anónimas** (prueba sin registro) no usan IA. El resto de la app les funciona igual.
5. **Límites de consumo** (minuto / hora / día, y tokens si el proveedor los informa).
6. **Disponibilidad del proveedor** (el cortacircuito de siempre: clave rechazada, cuota, modelo, red).

Después aplica el **proveedor global** (ver §3) y solo entonces llama.

**Nada de esto se decide en el navegador.** Ocultar un botón no restringe nada: la comprobación real es esta. Los intentos de saltársela se probaron y fallan todos:

| Intento | Resultado |
|---|---|
| Sin cookie / con cookie inventada | `401 · sesión no válida` |
| Mandar `usuario_id` de otro en el cuerpo | el servidor lee la **sesión**, no el cuerpo |
| Cabeceras `X-Admin` / `X-Rol` inventadas | `401 · sesión no válida` |
| Usuario normal llamando a rutas de administración | `403 · solo administrador` |

Las **claves de proveedores** viven solo en el servidor (`ia_groq.key`, `ia_nvidia.key`, `freellmapi.token`) y nunca viajan al navegador: el cliente solo manda el prompt.

---

## 3. Proveedor global y política de conmutación

- **Auto**, **Groq**, **Vireonix**, **FreeLLMAPI**, **NVIDIA**, **Ninguna** —se elige en Admin → «Control de IA».
- Si el administrador elige **uno concreto**, el servidor lo impone a las tres funciones, **lo pida quien lo pida**. Si ese proveedor falla: se informa del fallo y se registra; **no se cambia a otro en silencio** (sería decidir por el administrador y dejarle un panel en verde que no refleja la realidad). La respuesta marca `forzado: true` con el detalle del fallo.
- Con **Auto** rige el orden del proyecto (Groq → Vireonix → FreeLLMAPI → NVIDIA) y **sí hay conmutación** si una fuente falla, como siempre.
- El cliente ya no manda un proveedor por su cuenta: el selector manda lo que el usuario eligió, y si el administrador fijó uno, el selector se pone en ese.

**NVIDIA (Step 5 Preview):** sigue siendo la **última** opción de `auto`. Es un modelo de razonamiento: tarda **30–150 s** por respuesta. Justificación contrastada: con clave válida (84 modelos), generación directa 37 s, botón del panel 28,8 s, `explicarValidacion` 144 s, `proponer` 118 s. Por eso va al final (no altera el comportamiento conocido) y el Compositor **ya no lo aborta a los 60 s** cuando está elegido: ahora espera 190 s. No se ha subido a proveedor principal porque no hay una ganancia de calidad demostrada para estas tareas y sí un coste de latencia claro.

---

## 4. Permiso individual

- Se guarda en **`datos/ia_usuarios.json`** (0600, en `NUNCA_SERVIR`): `{usuario_id: {permitida, motivo, desde, auto}}`.
- **A propósito fuera de `usuarios.json` y de `free_prueba.json`**: bloquear a alguien no escribe ni un byte en sus datos de cuenta. Borrar ese fichero deja a todo el mundo permitido.
- Desde el panel: tabla con todas las cuentas (registradas y de correo), su permiso («Permitir uso de IA: SÍ/NO»), el motivo, la fecha y un botón para cambiar. Bloquear a uno **no afecta a los demás**.
- El bloqueo es **independiente** del interruptor global.

**Mensaje que ve el usuario bloqueado** (el mismo en todos los módulos y en la etiqueta del selector):

> No puedes usar las funciones de IA. El administrador de SkateDS ha restringido esta opción para tu cuenta.

No es un error técnico ni un fallo de proveedor. Si la IA está apagada globalmente, el mensaje es el de «desactivada por el administrador»; si es una sesión anónima, se le pide crear la cuenta gratuita; si ha llegado a un límite, se le dice cuál.

---

## 5. Registro de uso (`datos/uso_ia.jsonl`)

Una línea por petición (y **una por intento** cuando el orquestador prueba varias fuentes), con:

| Campo | Qué es |
|---|---|
| `ts`, `epoch` | fecha y hora (la segunda para calcular ventanas) |
| `usuario`, `usuario_id`, `rol` | quién |
| `funcion`, `tarea` | función de SkateDS: `validacion` / `coreografia` / `compositor` / `general` / `prueba` |
| `proveedor`, `proveedor_pedido` | el que respondió y el que se pidió (si difieren, hubo conmutación) |
| `modelo` | modelo concreto |
| `resultado` | `ok` · `parcial` · `fallo` · `limite` · `bloqueado` · `rechazado` |
| `error`, `motivo` | el error del proveedor o el motivo del rechazo |
| `duracion_s` | segundos reales |
| `prompt_len`, `prompt_sha`, `prompt_resumen` | resumen auditable: hash SHA-256 recortado + primeros 240 caracteres |
| `tokens` | `{"in", "out", "total", "con_dato"}` **solo si el proveedor informa**; si no, `null` |
| `reintentos` | cuántos intentos llevaba |

**Lo que NO se guarda**, a propósito: claves, contraseñas, tokens de sesión ni documentos enteros. El resumen tapa cualquier cosa que parezca un secreto. Lo puede consultar solo el administrador (endpoints de admin, 403 para el resto).

**Retención:** `ia_retencion_dias` (por defecto 90). Al arrancar, y cada 500 escrituras, el registro se poda; el arranque dice cuántas líneas se rotaron.

**Consultas del panel:** historial global o por usuario con total, correctas, fallidas, rechazadas, duración media y máxima, tokens (con «sin dato» cuando el proveedor no informa), por función, por proveedor, por modelo, por día, por semana, por mes, historial de bloqueos y las últimas peticiones una a una con su resumen y su hash.

---

## 6. Límites y avisos

- **Límites por usuario:** peticiones por minuto, por hora y al día, y tokens al día (0 = sin límite). Se cuentan **en memoria**, sembrados del registro al arrancar (un reinicio no regala cuota) y se comprueban antes de llamar.
- **Los administradores quedan fuera** de los límites a propósito: sus botones de prueba son de diagnóstico y bloquearles el panel les impediría arreglar lo que hay que arreglar.
- **Avisos** (panel): pico de peticiones en 10 min, errores continuados (≥70 % de las últimas 20, mínimo 8) y consumo desproporcionado (≥3× la mediana diaria).
- **Bloqueo automático:** **apagado por defecto**. Encendido, bloquea **solo al usuario** que triplica el umbral de pico, con motivo y fecha, y lo anota en el registro administrativo. Nunca bloquea a la instalación.
- **Registro administrativo** (`datos/ia_admin_log.jsonl`): quién cambió qué y cuándo (interruptor, proveedor, límites, permisos).

---

## 7. Panel de administración — «Control de IA»

Un solo bloque, debajo de «IA en tiempo real»:

1. Interruptor general + proveedor global.
2. Límites (minuto / hora / día / tokens) + umbral de aviso + bloqueo automático.
3. Registro: resumen auditable sí/no + días de retención.
4. Permiso por usuario (tabla con SÍ/NO, motivo, fecha).
5. Historial (global o por usuario) con estadísticas y detalle.
6. Avisos de uso anormal + quién está bloqueado.
7. Cambios administrativos.
8. **Comprobar FFmpeg** (prueba real del binario).

El selector de proveedor que estaba en «Configuración» se movió aquí, para no tener el mismo control en dos sitios (en Configuración queda un texto que dice dónde está).

---

## 8. Endpoints nuevos (todos solo administrador)

| Ruta | Para qué |
|---|---|
| `GET/POST /api/admin/ia/control` | leer y guardar el control global |
| `POST /api/admin/ia/usuarios` | lista de cuentas con su permiso |
| `POST /api/admin/ia/usuario` | permitir o bloquear la IA de una o varias cuentas |
| `POST /api/admin/ia/historial` | historial y estadísticas (global o por usuario) |
| `POST /api/admin/ia/alertas` | avisos + registro de cambios |
| `POST /api/admin/ffmpeg/prueba` | prueba real de FFmpeg |

Todos devuelven `403 · solo administrador` sin sesión de administrador.

---

## 9. Reversión

| Qué | Cómo | Efecto |
|---|---|---|
| Permisos individuales | borrar `datos/ia_usuarios.json` | todo el mundo vuelve a tener IA (como antes de la v15.10.1 para los usuarios) |
| Interruptor global | Admin → Control de IA → desmarcar, o `config.json` | nadie usa IA |
| Límites y avisos | mismos controles (0 = sin límite) | sin límites |
| Registro | `ia_registro_contenido` en off, o menos días | deja de guardar resúmenes |
| Todo el despliegue | `prod-v15-9-1/revertir-skateds.sh <copia>` + reinicio | vuelta a la versión anterior |

---

## 10. Pruebas realizadas (v15.10.1)

Contra el servidor real y en el navegador, con tres perfiles (admin, free, pro) y el binario real:

1. Sin sesión → 401. Cookie inventada → 401. `usuario_id` ajeno en el cuerpo → ignorado. Cabeceras falsas → 401.
2. **admin, free y PRO usan la IA** (respuestas reales del proveedor).
3. Bloqueo individual → `403` con el mensaje exacto; los demás siguen.
4. Interruptor global apagado → los tres bloqueados; las comprobaciones de credencial del admin siguen.
5. Proveedor global = NVIDIA → se aplica aunque el cliente pida otro; si falla, `502 forzado: true` sin conmutación.
6. `ninguna` → nadie usa IA.
7. Límites → `429` con «1/1 en 1 min» y rechazo registrado.
8. Historial, avisos y cambios administrativos → datos correctos.
9. FFmpeg → 6/6 (binario, `-version`, `-buildconf`, codecs, muxers y codificación real de vídeo+audio).
10. Interfaz: selector visible para el usuario autorizado, oculto para el bloqueado, mensaje en la etiqueta, panel completo operativo (FFmpeg, historial, avisos, bloqueo desde la tabla).
11. `verificar.py` → sin claves i18n sin definir (71 claves nuevas en es/ca/eu/gl).
