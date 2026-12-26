# Auditoría completa SkateDS — 2026-12-21

🛼 «Tu patinaje, bajo control» · Producción https://skateds.duckdns.org **v15.20.41** (solo lectura) ·
Copia local auditada en `~/workspace/skateds-audit/` (código sin datos ni secretos) ·
Arreglos **solo en local** como **v15.20.42**, sin push ni despliegue. Backup previo:
`docs/backup-pre-auditoria-15.20.41.tgz`.

Método: lectura de código (`servidor.py` 20.235 líneas + JS), cabeceras y rutas públicas de
producción con curl, nginx/systemd/permisos/git en la VPS por SSH (solo lectura), y auditoría
física con Playwright/Chromium headless contra servidor local con datos de prueba
(móvil 390×844 y ordenador 1280×800). Lista completa botón a botón en
`docs/lista-boton-a-boton.md` (864 líneas) y capturas en `docs/capturas/`.

---

## 1. Lo que está bien

- **Contraseñas**: PBKDF2-HMAC-SHA256, 200.000 iteraciones, sal aleatoria de 16 bytes,
  comparación con `hmac.compare_digest`. Nunca en claro.
- **Sesiones**: token aleatorio de 32 bytes, cookie `HttpOnly; SameSite=Lax`, caducidad
  30 días, revocación al cambiar de método de acceso / restablecer contraseña, tokens de
  baja tapados en el log.
- **OAuth/OIDC** (Google/Apple/Microsoft): `state` + `nonce` + PKCE S256, intercambio y
  validación del `id_token` (firma RS256) en el servidor, cuenta buscada por `sub` nunca
  por correo, vinculación atada a la sesión concreta que la empezó. Drive OAuth igual
  (state + sesión). Desactivado por defecto hasta configurarlo.
- **Recuperación y Free**: código por correo con hash guardado (no el código), caducidad,
  límite de intentos/envíos, respuesta genérica («si el correo está registrado…») sin
  enumerar cuentas. Entrada Free solo con token de un solo uso tras verificar el correo.
- **Autorización**: todos los métodos `_api_admin_*` exigen rol admin (comprobado uno a
  uno; única excepción el callback de Drive, protegido por state+sesión). Proyectos y
  audio filtrados por dueño en el servidor (LIST/LOAD/DELETE/SAVE y audio con proyecto
  propio + SHA-256 + tamaño + tipo). Sin sesión: 401 en API, 303 a login en páginas;
  `servidor.py`, `acceso.json`, `usuarios.json`, `config.json`, `sesiones.json`,
  `.git/config`, `datos/`, `nucleo_ia/claves.py`, `backup.py` → 303 en producción.
- **SSRF**: allowlists cerradas y separadas (fuentes oficiales / IA / biblioteca Drive /
  importador), subdominios controlados, IP privada y redirecciones revalidadas en
  descargas acotadas, importador rechaza IP literal/localhost/`.local` y nombres que
  resuelven a red interna. Probado: `/api/proxy` a 127.0.0.1 y a example.com → 502
  «dominio no permitido»; importar URL interna → 403. Sin SQL en servidor (no hay SQLi);
  subprocess siempre con lista de argumentos, sin `shell=True`, sin eval/pickle.
- **Subida de audio**: sesión + proyecto propio + tope 64 MB + SHA-256 verificado +
  nombre de fichero generado por el servidor + tipo audio/video. Sin ejecución.
- **Cabeceras** (producción): CSP `frame-ancestors 'none'; object-src 'none';
  base-uri 'none'`, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`. Sin CORS.
  Certificado válido hasta 2027-03-16. ufw: solo SSH y nginx (8206 no expuesto).
  Servicio systemd como usuario `albert`, no root.
- **Secretos**: en la VPS, permisos 600 y carpeta `datos/` 700. **Ningún secreto
  commiteado**: ni en el árbol actual ni en el historial (por nombre de fichero y por
  patrones de clave privada/token). El repo es detectstudiopro/skateds.
- **i18n**: 3.487 claves comunes es/ca/gl/eu, ninguna falta en ningún idioma; selector
  probado en los 4 (Projecte/Proxecto/Proiektua/Proyecto sin errores). Herramienta
  `herramientas/comprobar_emoji_i18n.py` en verde. Eslogan presente en correos.
- **Físico**: las 15 secciones abren en móvil y ordenador, sin overflow horizontal,
  sin errores JS al navegar; 385 botones clicados sin error + 184 en segunda pasada,
  30 deshabilitados en estado vacío (correcto), diálogos de aviso claros
  (p. ej. Planned Programs pide patinador/club/federación).

## 2. Lo que fallaba — causa

### Graves / importantes
1. **Cookie sin `Secure` y sin HSTS en producción.** `Secure`/HSTS solo se ponían con
   TLS directo (`con_tls`), pero en la VPS nginx termina el TLS y habla HTTP con la app.
2. **Entrar sin «Recordar sesión» rompía la sesión**: ponía `Max-Age=0`, que borra la
   cookie al instante. Probado: login 200 → `/api/rol` 401.
3. **Guardar proyectos >512 KB en el servidor fallaba siempre** («proyecto no válido»):
   `_cuerpo()` cortaba a 512 KB aunque `MAX_PROYECTO` es 4 MB. Probado con 600 KB.
4. **Claves Pro sin límite de intentos** (`entrar_pro`, `activar`, `estado`): prueba
   ilimitada de claves. Las claves son `MDS-` + 64 bits hex (no adivinables en la
   práctica), pero el límite faltaba.
5. **Bloqueo de login global**: 10 fallos de cualquiera bloqueaban a todo el mundo
   2 minutos (DoS trivial contra el admin).
6. **IP falsificable**: se usaba el primer valor de `X-Forwarded-For`, que pone el
   cliente; afecta a límites por IP y a la prueba Free.
7. **Secretos sin `.gitignore` en la raíz de la VPS**: `acceso.json`, `claves_pro.json`,
   `config.json`, `oidc.json`, `drive_token.json`, `sesiones.json`, etc. están
   *untracked* y sin ignorar — un `git add -A` los commitearía. Además hay **copias
   duplicadas y viejas** de esos ficheros en la raíz y en `datos/` (la app usa
   `datos/` por `MDS_DATOS`); `datos/rclone.conf` está 640 root:albert (legible por
   el grupo) y `backup_clave.key` solo existe en la raíz.
8. **`mis_proyectos.json` no estaba en `NUNCA_SERVIR`** (ni otros 10 ficheros de
   datos). Con `MDS_DATOS=datos/` lo tapa la regla de directorio, pero en una
   instalación con datos junto al código cualquier sesión podría leer los proyectos
   de todos por HTTP.
9. **Rendimiento**: todo salía `Cache-Control: no-store` y el JS/CSS **sin gzip**
   (el gzip de nginx por defecto solo cubre HTML; verificado en producción:
   app.js 971.722 B sin comprimir). Cada entrada redescargaba ~6,7 MB de JS/CSS
   (74 scripts, incluidos los 4 diccionarios ~980 KB y app.js ~950 KB, sin `defer`).
   Además index.html referenciaba `?v=15.20.40` con la app en 15.20.41.

### Menores
10. `esc()` de app.js no escapaba comillas y se usa dentro de atributos
    (`value="…"`, `data-id="…"`): un nombre con comillas rompía el atributo
    (XSS almacenado vía nombres de fuente/fichero). roles.js ya lo hacía bien.
11. Error JS en Admin→IA: `Cannot set properties of null (setting 'onclick')` al
    cambiar de subpestaña antes de que respondiera el fetch (reproducido).
12. El 404 de la API listaba todas las rutas (`available_routes`).
13. Enumeración por tiempo/mensaje en login: usuario inexistente respondía sin
    PBKDF2 y el admin legacy tenía mensaje distinto («Usa la contraseña del
    administrador»).
14. Botón de acceso de los correos con ⛸️ en los 4 diccionarios (debía ser 🛼).
15. `sw.js` en producción es el *kill-switch* de depuración («NO es para producción»
    dice su propio comentario): no hay PWA offline; cada visita va a red.
16. Errores silenciosos: 97 `catch {}` vacíos en JS propio, ~91 `except: pass` en
    servidor.py, sin `window.onerror` que reporte al servidor (Admin→Errores solo
    ve errores de IA). 308 `innerHTML` en JS (con `esc()` en general, ver nº 10).
17. i18n mezclado menor: 87 textos largos de gl idénticos al es (parte puede ser
    gallego válido), 9 en ca, 1 en eu; claves extra `ayuda.*` con sufijos en euskera
    también en ca; tarjeta del Mapa «reparto en el hielo» y «Composicion» sin acento.
18. Sesiones y claves Pro guardadas en claro en disco (600): quien lea `sesiones.json`
    puede suplantar sesiones vivas; quien lea `claves_pro.json` tiene las claves.
19. CSRF: sin comprobación de Origin (decisión documentada en el código por los
    proxies de Home Assistant). Mitigado por SameSite=Lax + JSON (preflight CORS sin
    respuesta), pero un POST `text/plain` con cuerpo JSON se parsea igual.
20. `/js/tmp_letitbe_mid.txt` y `js/_manifiesto_prueba.json` (296 KB) se sirven sin
    sesión como estáticos; `/manual/` público sin sesión (decisión documentada).
    CSP sin `script-src`/`style-src` (documentado: estilos en línea).

## 3. Arreglado en local (v15.20.42, sin desplegar)

Backup previo en `docs/backup-pre-auditoria-15.20.41.tgz`. Versionado:
`version.txt` 15.20.42, `?v=15.20.42` en index.html (78 referencias), CHANGELOG es+ca.

| Arreglo | Ficheros |
|---|---|
| Cookie `Secure` + HSTS tras proxy (`X-Forwarded-Proto`), `Permissions-Policy` | `servidor.py` |
| «No recordar» = cookie de sesión (sin Max-Age) | `servidor.py` |
| `_cuerpo()` hasta `MAX_PROYECTO`+1 MB: proyectos de 600 KB ya guardan | `servidor.py` |
| Límite de intentos en claves Pro (por IP, 429) | `servidor.py` |
| Bloqueo de login por IP+usuario, no global | `servidor.py` |
| IP desde `X-Real-IP`; XFF solo último valor | `servidor.py` |
| `NUNCA_SERVIR` +11 ficheros de datos | `servidor.py` |
| 404 API sin listar rutas; login sin enumeración (mensaje genérico + hash de relleno) | `servidor.py` |
| Gzip de estáticos de texto + caché inmutable 1 año para `?v=` (app.js 972→259 KB) | `servidor.py` |
| `esc()` escapa comillas simples y dobles | `js/app.js` |
| Guardas null en botones Admin→IA | `js/motores/roles.js` |
| ⛸️→🛼 en botón de correo | `js/i18n/dic_{es,ca,gl,eu}.js` |
| `.gitignore` cubre secretos/datos de la raíz | `.gitignore` |

Verificación post-arreglo (local, datos de prueba): login con/sin recordar → rol 200;
bloqueo Pro 429 sin bloquear el login; proyecto 600 KB guardado; gzip+caché inmutable;
HSTS y cookie `Secure; HttpOnly; SameSite=Lax` con proxy simulado; 15 secciones en
móvil y ordenador sin errores JS; `py_compile` y `node --check` en verde;
`comprobar_emoji_i18n.py` en verde. No hay suite de tests en el repo que ejecutar
(solo esa herramienta); los tests existentes son esa comprobación.

## 4. Pendiente / decisión de Albert

1. **Desplegar v15.20.42** (push a main = producción): decisión suya. Ojo: al
   desplegar, la caché inmutable exige que `?v=` suba en cada versión (ya subido a
   15.20.42); si una versión futura no lo sube, el navegador servirá JS viejo.
2. **Limpiar duplicados de secretos en la raíz de la VPS** y dejar solo `datos/`;
   poner `datos/rclone.conf` a 600. No tocado (producción solo lectura).
3. **SW/PWA**: ¿se quiere offline de verdad o se deja el kill-switch? Decisión.
4. **Sesiones/claves Pro hasheadas en disco**: cambio mayor con migración; ¿vale la
   pena para escala familiar? Decisión.
5. **CSRF Origin**: ¿se añade comprobación de Origin para POST con cookie, sabiendo
   que puede romper accesos vía proxy de Home Assistant? Decisión.
6. **Rendimiento mayor**: cargar solo el diccionario del idioma activo (ahorra
   ~730 KB), `defer`/división de app.js, CSP con `script-src`. Trabajo grande.
7. **Errores silenciosos**: reporte de errores JS al servidor + revisar los 97
   `catch {}`. Trabajo medio.
8. **i18n**: revisar los 87 textos gl idénticos al es y las claves `ayuda.*` de ca;
   «en el hielo» → pista; «Composicion» → «Composición».
9. Borrar `js/tmp_letitbe_mid.txt` y decidir si `_manifiesto_prueba.json` viaja.

## 5. Lista completa botón a botón

En `docs/lista-boton-a-boton.md`: cada sección (mapa, proyecto, reglamento, música,
biblioteca, multipista, editor-musical, compositor, análisis, composición, validación,
coreografía, mapa-energia, resultado, admin + cabecera/nav) en móvil y ordenador, con
inventario de controles (Admin: 339/341 visibles), campos/selectores presentes, y
resultado por botón (✅ ok / ⚠️ deshabilitado en vacío o enlace externo / ❌ falla).
Resumen: 30/30 navegaciones ok; 385 botones ok a la primera; 184 ok en segunda pasada
JS; 30 deshabilitados en estado vacío; 2 diálogos de aviso correctos; fallos: botón
✕ del compositor no clicable por estar deshabilitado (timeout del robot, no de la
app), error JS de Admin→IA (arreglado), 404 de `content-sheets/manifest.json` y
`/manual/` solo en la copia local inicial (en producción existen; ya copiados),
502 de IA en Validación sin proveedor configurado en local (esperado).
Capturas de las 15 secciones × 2 tamaños + login en `docs/capturas/`.

## 6. No verificado

- Producción con sesión real (solo pantallas públicas y cabeceras; lo demás en local).
  El Chromium headless no pudo abrir producción (proxy), así que lo visual de
  producción no se comprobó; sí por curl.
- Flujos con datos reales: importar audio/URL (yt-dlp), análisis con música real,
  composición/exportación con proyecto lleno, IA con proveedores reales, envío de
  correo (SMTP), OAuth real con Google/Microsoft, backup/rclone/Drive, clave Pro
  real, prueba Free completa por correo.
- Campos de formulario uno a uno (inventariados todos; rellenados solo login,
  idioma y los que los botones necesitaron). Subidas de fichero reales.
- iPhone/Safari real, instalación PWA, micrófono, reproducción de audio audible.
- `motor/yt_dlp` vendorizado (terceros) no auditado línea a línea; `nucleo_ia`
  revisado solo en superficie (sin subprocess inseguros detectados).
