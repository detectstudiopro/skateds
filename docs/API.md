# MusicDetectStudio — API HTTP

**Para qué está esto escrito:** para el *cliente nuevo* — la app de hoy, una
PWA, una app de móvil o de escritorio — que quiera hablar con la Pi sin
adivinar. Era un pendiente declarado: el contrato «POST + X-Metodo» salió
probando el ciclo Pro (ESTADO §33.13) y aquí se documenta «antes de que un
cliente nuevo dé por hecho lo otro», como dice el mapa (punto 2 de F8/F9).

**De dónde sale:** del código (`servidor.py`) y de los docstrings de sus
propios endpoints. **Si este documento y el código discrepan, manda el
código** — esto es una fotografía honesta del contrato, no un diseño
aparte. Lo que ya está testado contra el código vive en las suites citadas
al final (§9).

---

## 1. Los cinco principios del contrato

1. **El verbo va en la cabecera `X-Metodo`, no en el método HTTP.** El
   servidor solo implementa `do_GET` y `do_POST`: mandar `PUT`, `DELETE` o
   `PATCH` como método HTTP devuelve **501**. No es un capricho — permite
   que un cliente antiguo que solo sabe `POST` siga funcionando, y que las
   cuatro operaciones de un recurso (`/api/proyectos`) convivan en una sola
   ruta. Ejemplo: `POST /api/proyectos` con `X-Metodo: SAVE`.
2. **`Content-Type: application/json` siempre** que el cuerpo sea JSON. La
   única excepción binaria es `/api/computo/analisis` (§5.2), que lleva un
   WAV y **no** usa `X-Metodo`: allí el verbo es el método HTTP.
3. **Toda respuesta trae `ok: true|false`.** El fallo lleva `error` en
   claro, en español, legible para una persona. Nada de códigos internos
   sin traducir.
4. **GET es solo lectura** (registro de normativa, catálogo de IA,
   configuración de la biblioteca). Lo que cambia datos, va por `POST`.
5. **Cada sesión ve lo suyo.** Los proyectos, el uso de IA y las copias se
   resuelven por sesión/usuario; el administrador ve lo de todos (y lo dice
   su rol, comprobado función a función).

## 2. Sesión y roles

| pieza | detalle |
|---|---|
| Cookie | `mds_sesion`, con `Path=/; HttpOnly; SameSite=Lax`, y `Secure` **solo** cuando la conexión es TLS de verdad (sobre HTTP plano una cookie `Secure` no se guarda y entraría en bucle) |
| Caducidad | 30 días (`SES_DIAS = 30`) |
| Entrar | `POST /api/login` (usuario + clave) · `POST /api/entrar_free` (prueba gratuita anónima) · `POST /api/entrar_pro` (clave Pro) |
| Salir | `POST /api/salir` |
| Primer arranque | `POST /api/crear_acceso` solo funciona **una vez** (si aún no hay usuario); después contesta 403 «ya existe un usuario». Clave mínima: 8 caracteres |
| Roles | `free` (prueba con días restantes) · `pro` (365 días desde la activación) · `admin`. El rol de admin se comprueba **dentro de cada endpoint** y devuelve 403 |
| Sin sesión | En `POST`: **401**. En `GET`: redirección a la página de acceso, salvo estáticos (`/js/`, `/css/`, `/img/`, `/fonts/`, `/webfonts/`, `/favicon`) |
| Prueba caducada | **402** con `prueba_caducada: true` para casi todo. Se deja pasar (`LIBERADAS_SIN_PRO`): `/api/rol`, `/api/clave_pro/estado`, `/api/salir`, `/api/cambiar_clave` — es decir, consultar el rol y activar una clave Pro, la única salida que tiene el usuario |
| Freno al login | Tras intentos fallidos: **429** «Demasiados intentos: espera 2 minutos» |

## 3. Códigos de error

| código | cuándo |
|---|---|
| **400** | Petición malformada: falta un campo obligatorio, email inválido, WAV vacío o inválido, política sin aceptar, `X-Metodo` desconocido donde aplica |
| **401** | Sin sesión o credenciales incorrectas: login, clave Pro no válida/revocada/no pagada, sesión caducada |
| **402** | Prueba gratuita caducada (`prueba_caducada: true`); fuera de las cuatro rutas liberadas, todo se cierra |
| **403** | «solo administrador» · «usuario bloqueado» · «la clave actual no es correcta» · «ya existe un usuario» · «sesión requerida» · «esta clave ya está activada en otro dispositivo» |
| **404** | Ruta desconocida, o fichero fuera de la lista blanca de estáticos |
| **409** | Conflicto: ya existe una solicitud Pro con ese email (y estado pendiente/pagada) |
| **413** | Cuerpo más grande que el tope: audio > 48 MB · documento > 15 MB |
| **415** | El cuerpo de `/api/computo/analisis` no es WAV |
| **429** | Login bloqueado por intentos (2 minutos) |
| **500** | Fallo interno del servidor (p. ej. falta `herramientas/computo_analisis.js`) |
| **501** | Método HTTP distinto de GET/POST (el `PUT`/`DELETE` de verdad) |
| **502** | Proxy o descarga: la fuente remota falló, o el dominio no está en la lista blanca, o la URL no es http/https |
| **503** | `sin_motor`: el servidor no tiene `node` instalado (la Pi de hoy es este caso; la app lo dice, no lo rellena) |
| **504** | El análisis en servidor pasó de `COMPUTO_TIMEOUT_S` (120 s) |

## 4. Rutas SIN sesión (públicas)

| ruta | verbos | nota |
|---|---|---|
| `GET/POST /api/certificado` | GET · POST | Sin sesión **a propósito**: es lo que lee el sensor de Home Assistant. Devuelve caducidad, dominios y si TLS está montada |
| `POST /api/crear_acceso` | POST | Solo el primer arranque (§2) |
| `POST /api/login` | POST | 401/429 según §3 |
| `POST /api/entrar_free` | POST | Abre sesión `free` |
| `POST /api/entrar_pro` | POST | Clave Pro; 401 si no es válida o está revocada |
| `POST /api/salir` | POST | Cierra la sesión |
| `POST /api/pro/solicitar` | POST | Cuerpo `{email, politica: true}`; 400 si falta alguno, 409 si ya hay solicitud |
| `POST /api/clave_pro/activar` | POST | **Lee los dos almacenes** (§6) |
| `POST /api/clave_pro/estado` | POST | Estado de una clave (`origen`, revocación, dispositivo) |
| `POST /api/biblioteca/config` | POST | La función comprueba **dentro**: leer exige sesión, escribir exige administrador **y** `X-Metodo: POST` (un POST sin `X-Metodo` solo lee) |

## 5. Rutas CON sesión

### 5.1 Proyecto — el contrato principal

`POST /api/proyectos`, con `X-Metodo`:

| `X-Metodo` | qué hace |
|---|---|
| `SAVE` | Guarda o sobrescribe (el id lo pone el cliente) |
| `LIST` | Lista los de **esa sesión**: solo metadatos, sin contenido |
| `LOAD` | Carga uno por id |
| `DELETE` | Borra uno. Arrastra su audio asociado: la copia se borra completa |

El contrato completo, con sus ejemplos, está en el docstring del propio
`_api_proyectos` — está escrito para leerse antes de escribir un cliente,
y la suite `proyectos_api_prueba.py` comprueba **que ese docstring exista y
explique `X-Metodo`, el 501, la sesión y el aislamiento por usuario**. Ese
docstring manda sobre este resumen si algo cambia.

### 5.2 Cómputo — análisis en el servidor

`POST /api/computo/analisis`:

- `Content-Type: audio/wav` y el WAV entero en el cuerpo (PCM16 o float32).
  **No** lleva `X-Metodo`: el verbo es el método HTTP porque el cuerpo es
  binario.
- Ejecuta el **mismo motor que el navegador** (el arnés `node` llama a
  `js/motores/analisis.js` y `tempo.js`): no hay un segundo algoritmo que
  pueda discrepar un día sin que nadie se entere.
- El audio **no se guarda**: se analiza y se descarta. Esto es cómputo,
  no almacenamiento.
- Respuesta: `{ok, analisis: {...}, procedencia: {motor, ejecutado_en,
  runner}}`. El `analisis` es byte a byte el del navegador, con sus campos
  honestos (`campos_pendientes`, estados `estimado|indeciso|sin_datos|pendiente`).
- Errores: 400 · 413 (> 48 MB) · 415 (no WAV) · 500 · 503 `sin_motor` · 504 (120 s).

### 5.3 Copias y administración de proyectos

| ruta | notas |
|---|---|
| `POST /api/proyecto/subir` | La copia que ve el **administrador**, con consentimiento explícito en la app. Es otra cosa que `SAVE` (que es el guardado del dueño) |
| `POST /api/admin/proyectos` | `{accion: "listar"|"borrar"|"borrar_todo", ...}`, solo admin |

### 5.4 Rol y cuenta

`POST /api/rol` (rol, prueba restante, estado Pro) · `POST
/api/cambiar_clave` (403 si la clave actual no es correcta).

### 5.5 IA y red

| ruta | notas |
|---|---|
| `POST /api/ia` | **Solo administrador** (403 «el uso de IA es solo del administrador»): las claves las paga y configura el admin, y que cualquiera pudiera llamarlas a escondidas sería gasto sin permiso. Cuerpo: `proveedor`, `prompt`, `contexto`/`tarea` |
| `GET /api/ia/catalogo` | Solo admin: modelos disponibles **ahora** |
| `POST /api/proxy` | Trae una URL por el servidor (CORS de fuentes que no lo permiten). Solo `http/https` y **lista blanca de dominios escrita en el código** (`HOSTS_OK`): la lista la elige el servidor, nunca el cliente |
| `POST /api/proxy_lote` | Hasta 24 ítems en paralelo (6 hilos); cada ítem contesta `{id, ok, status, cuerpo|error}` por separado |
| `POST /api/descargar` | Descarga un documento oficial a `reglamentos/nuevos/` con su `sha256`. Misma lista blanca, tope 15 MB. Requiere sesión |
| `POST /api/sheet_instalar` | Solo admin: «cargar una hoja oficial» cambia lo que ven todos, como el resto de datos reglamentarios |

### 5.6 Biblioteca y fuentes

| ruta | notas |
|---|---|
| `POST /api/biblioteca/leer` | Lee el **catálogo** de una fuente ya configurada. NO descarga audio (si la fuente contesta con un MP3, error: no se reenvía), NO acepta URLs libres (el `id` se busca en la config guardada), NO guarda lo leído |
| `GET /api/biblioteca/config` | Cualquier sesión: sirve para pintar qué fuentes hay |
| `POST /api/biblioteca/config` | Admin, con `X-Metodo: POST` |

### 5.7 Administración (todas solo admin: 403 «solo administrador»)

| ruta | operación según `X-Metodo` |
|---|---|
| `/api/admin/uso` | uso de IA (totales, fallos, últimas) |
| `/api/admin/errores` | log de errores |
| `/api/admin/config` | leer: `POST` sin `X-Metodo` · guardar: `X-Metodo: POST` |
| `/api/admin/claves` | listar: sin `X-Metodo` · crear: `POST` · enviar: `PUT` · revocar: `DELETE` |
| `/api/admin/pro` | listar: sin `X-Metodo` · confirmar pago: `POST` · reenviar: `DELETE` |
| `/api/admin/backup` | ver: sin `X-Metodo` · acción (`probar`/`ahora`): `POST` · configurar: `PUT` |
| `/api/admin/smtp` | ver: sin `X-Metodo` · guardar: `POST` · probar envío: `PUT` |
| `/api/admin/usuarios` | listar: sin `X-Metodo` · crear: `POST` · actualizar: `PUT` · borrar: `DELETE` |
| `/api/admin/reglamentos` | ver: sin `X-Metodo` · guardar: `POST` |
| `/api/admin/capa` | ver: sin `X-Metodo` · guardar: `POST` |
| `/api/admin/normativa` | consultar: sin `X-Metodo` · ejecutar (`descubrir`/`comprobar`): `POST` · de un solo organismo: `PUT` |
| `/api/admin/temporadas` | por `accion` en el cuerpo (`listar` por defecto, `crear`, …) |
| `/api/admin/fuentes` | estado: sin `X-Metodo` · guardar: `X-Metodo: POST` |
| `/api/admin/certificado` | lectura de estado (caducidad, renovaciones, script presente) |
| `GET /api/admin/normativa/registro` | registro entero para auditar fuera de la app; va por GET porque se abre con un enlace, pero exige sesión de admin |

## 6. El flujo Pro, con sus dos almacenes

Decisión de producto (2026-10-05): **no se unifican los almacenes** — hay
datos en producción y migrarlos sería más arriesgado que leer los dos. Lo
que sí hace el servidor es que **la activación consulte las dos fuentes**.

| vía | fichero | cómo llega la clave |
|---|---|---|
| **Manual** | `claves_pro.json` | el admin la crea en el panel (venta por otro canal, prueba, regalo) y puede enviarla/revocarla |
| **En línea** | `pro_solicitudes.json` | alguien `POST /api/pro/solicitar` → el admin confirma el pago (`X-Metodo: POST`) → se genera ahí dentro y se manda por correo |

- `POST /api/clave_pro/activar {clave, dispositivo}` → **200** con
  `origen: admin | solicitud` y fecha de activación, o:
  - **401** clave no válida / no pagada / **revocada**;
  - **403** «esta clave ya está activada en otro dispositivo» (una clave,
    un dispositivo);
- `POST /api/clave_pro/estado` devuelve lo mismo sin activar.

Está testado de punta a punta en `herramientas/pro_prueba.py` (32 pruebas,
incluye que los dos ficheros **no se mezclen**) y verificado en navegador
(ESTADO §33.13).

## 7. Límites, de un vistazo

| cosa | tope |
|---|---|
| Cuerpo JSON | 512 kB (por encima, la función lo devuelve vacío: revisa los campos) |
| WAV de cómputo | 48 MB → 413 |
| Documento descargado | 15 MB (`MAX_ARCHIVO`) |
| Página por proxy | 3 MB (`MAX_PAGINA`) |
| Catálogo de biblioteca | 2 MB (`MAX_BIBLIOTECA`) |
| Lote de proxy | 24 ítems, 6 hilos |
| Análisis en servidor | 120 s → 504 |
| Sesión | 30 días |

## 8. Qué NO hace el servidor (y por qué lo dice)

- **No guarda el audio** que le llega al análisis: se analiza y se
  descarta. Esta API es cómputo, no un almacén de música.
- **No sirve ficheros sensibles**: `NUNCA_SERVIR` bloquea `acceso.json`,
  `servidor.py`, `ia_groq.key`, `claves_pro.json`, `config.json`,
  `usuarios.json`, `smtp.json`, `proyectos_usuarios.json`, la clave de
  cifrado de copias y su historial, entre otros. Sin listados de
  directorio (404) y con lista blanca de extensiones (`EXT_OK`).
- **No abre URLs libres**: proxy, descarga, biblioteca e IA usan listas
  blancas de dominios **escritas en el código** (`HOSTS_OK`, `HOSTS_IA`,
  `HOSTS_BIBLIOTECA`), una por uso y sin mezclar. Pasar un dominio en la
  petición no salta nada: el que llama elige la lista, pero la lista está
  en el código, no la pide el cliente.
- **Cabeceras de seguridad en un solo sitio** (para página, APIs, estáticos
  y HTML de acceso, sin que nadie tenga que acordarse): `Cache-Control:
  no-store`, `X-Content-Type-Options: nosniff`, `Referrer-Policy:
  same-origin`, `X-Frame-Options: DENY`. El porqué de lo que **no** se
  añade (CSP a medias, HSTS) está comentado en el propio `end_headers`.

## 9. Cómo se comprueba este documento

| suite | qué cubre de aquí |
|---|---|
| `herramientas/proyectos_api_prueba.py` | §1 y §5.1: `X-Metodo`, el 501 de los verbos HTTP de verdad, sesión, aislamiento por usuario, y que el docstring del endpoint siga declarando todo esto |
| `herramientas/computo_api_prueba.py` | §5.2: contrato byte a byte, errores 400/413/415/503/504, `campos_pendientes` |
| `herramientas/pro_prueba.py` | §6: los dos almacenes, `origen`, revocación, dispositivo (32/32) |
| `herramientas/smtp_modo_prueba.py` | el modo de correo (SSL/STARTTLS) que usa el envío de claves |
| `python3 herramientas/verificar.py` | todo lo anterior dentro de la suite global |
