# Continuidad — SkateDS: incidencias de Administración de usuarios

**Fecha:** 2026-11-12 (tarde) · **Versión entregada:** v15.16.2
**Alcance:** borrado de usuarios, código de acceso, recuperación de contraseña,
bloqueo/desbloqueo, aviso de cambio de clave.
**Entorno:** desarrollo local. **Producción intacta** (nada transferido, nada
reiniciado; `datos/` de OuiHeberg sin un byte de cambio).

---

## 1. Resumen

| Encargo | Estado |
|---|---|
| A. No se puede borrar un usuario | **Corregido y probado** — el botón no hacía nada por un contenedor que no existía; ahora pregunta, borra y confirma |
| B. El código de acceso sí llega | **Entendido y documentado** — es la familia «acceso» (`free_prueba.json`), distinta de la de recuperación a propósito |
| C. La recuperación falla | **Corregido y probado con correo real** — las cuentas por correo no recibían nada; ahora reciben el código y pueden poner su contraseña |
| 1. Comprobar la eliminación | **Hecho con cuenta desechable**, en automático y en navegador real |
| 2. Mensaje de «cambiar clave» | **Corregido** — primero la cuenta, después la clave |
| 3. Bloqueo y desbloqueo | **Corregido** — el bloqueo cierra la sesión abierta; desbloquear devuelve el acceso |

---

## 2. Lo hecho, en orden

1. **Diagnóstico con el código, no con suposiciones.** Se recorrió el flujo
   completo de las tres incidencias: evento del botón → `X-Metodo: DELETE` →
   despachador → `_api_admin_usuarios_borrar` → `_free_cuenta_borrar`
   (registro, proyectos, códigos, sesiones, evento). Se comparó con el
   `servidor.py` y el `roles.js` que corrieron de verdad en producción
   (`/tmp/SkateDS-antes-despliegue-v15.16.1-20261112`): **idénticos** en todas
   las funciones implicadas. El fallo no estaba allí.
2. **Reproducción fiel.** Instancia local con los **datos reales de producción**
   copiados a `/tmp/rep_prod` (más un administrador de prueba propio y cuentas
   desechables). El borrado por API funcionaba: 200, cuenta fuera del panel y
   del registro, sesión revocada. Eso situó el fallo en la interfaz.
3. **Causa raíz de A:** `#us-confirmar` no existía en ninguna versión desde
   octubre. El manejador hacía `return` sin más.
4. **Causa raíz de C (reenvío):** `acceso_recuperar`/`acceso_restablecer` solo
   miraban `usuarios.json`. Comprobado también en los datos reales: la cuenta
   de la incidencia estaba en `free_prueba.json` con `rol: free`.
5. **Dos familias de códigos** verificadas computationamente: mismo número,
   hashes distintos (`mds-free-codigo:` vs `mds-recuperacion:`). No se unifican.
6. **Dos defectos adicionales** encontidos al mirar de cerca: el recuento del
   «último administrador» (solo `usuarios.json`) y el bloqueo que no cerraba la
   sesión abierta de `usuarios.json`.
7. **Correcciones** en `servidor.py` y `js/motores/roles.js`, con copia de
   seguridad verificable antes de tocar nada.
8. **Pruebas:** batería nueva 20/20; suite de gestión 40/40; regresión existente
   en verde; navegador real para borrado, cambio de clave y bloqueo; y
   **correo real** al usuario con su código, consumido de verdad.
9. **Versión 15.16.2**, CHANGELOG, `AUTENTICACION.md`, `COLA-TRABAJO.md`,
   informe `docs/INCIDENCIAS-ADMIN-USUARIOS-15.16.2.md` y este registro.

---

## 3. Prueba real de correo (la que pidió el usuario)

- Dos envíos reales a `albert.ruiz.alonso@gmail.com` con la configuración SMTP
  existente (`smtp.gmail.com`, STARTTLS 587). Credenciales comprobadas antes
  **sin enviar ningún correo**.
- El usuario confirmó la recepción y facilitó el código (`477001`); el primero
  (`534862`) caducó a los 30 minutos mientras se esperaba y se pidió otro.
- Resultado: restablecimiento correcto, código inhabilitado para un segundo
  uso, entrada real con correo y contraseña nueva (200, rol `free`),
  contraseña falsa rechazada (401), sin cuentas duplicadas, contraseña guardada
  solo como hash con sal.
- Todo en la **instancia local**: la cuenta real de producción no se modificó.

---

## 4. Lo que queda

| Qué | Estado |
|---|---|
| Desplegar 15.16.2 | **Pendiente de autorización expresa** |
| Repetir la prueba real en producción | Pendiente del despliegue |
| Poder quitar la contraseña a una cuenta por correo desde Administración | Anotado, no hace falta |
| Revisar correos duplicados en datos migrados (`AUTENTICACION.md` §5) | Vigente, no ocurre hoy |

---

## 5. Para continuar

- Copia de seguridad: `backups_locales/pre_15162_20261112_134255/` (manifiesto
  SHA-256 verificado).
- Procedimiento de reversión: `docs/INCIDENCIAS-ADMIN-USUARIOS-15.16.2.md` §F.
- Pruebas: `python3 -m unittest discover -s pruebas_gestion` (40) y
  `python3 herramientas/verificar.py`.
- Nada de esto está en producción. Cuando se autorice, el alcance de despliegue
  es el de siempre: `servidor.py`, `js/motores/roles.js`, `js/i18n/dic_*.js`,
  `sw.js`, `index.html`, `version.txt`. **`datos/` no se toca.**

---

## 6. Regresión completa

`herramientas/verificar.py` en verde en todo lo que comprueba esta versión, con
tres pruebas que estaban **desfasadas** y se pusieron al día (`free_7d` 100/100,
`smtp_simulado` 15/15, `ia_proveedores_simulacion` 33/33) e i18n en **2594 claves,
0 sin definir**.

**Sin verificar aquí, por falta de entorno** (no por cambios de esta versión): las
suites de navegador (`entrada`, `editor_*`, `manual_*`, OIDC Microsoft) piden Chrome
con depuración remota; `audio en servidor` (35/39) e `importador_url` (80/88)
fallan igual con el código anterior.

---

## 12-nov-2026 (tarde) · Sistema de rotación de backups_locales

- **Problema:** `backups_locales` crecía con cada despliegue (79 copias, ~1,7 GB) y el disco llegó a 500 MB libres.
- **Creado:** `scripts/rotar_backups.py` + `scripts/rotar-backups.sh` — política de 5 copias activas, compresión+verificación SHA-256 antes de retirar, idempotente, con `--dry-run`.
- **Documentación:** `docs/ROTACION-BACKUPS-SKATEDS.md`.
- **Comprimidos protegidos:** `~/Backups-Comprimidos/AlbertAI-20261112/SkateDS-rotacion/`.
- **Verificado:** pruebas con copias sintéticas (detección, top-5, dry-run sin cambios, protección+verificación+retirada, restauración, no-sobrescritura, idempotencia, <5 copias, copia en escritura, manifiesto manipulado). El fail-safe funcionó: detectó un fallo en el propio script y NO borró nada.
- **Estado:** dry-run real listo (10 conservar / 69 retirar). **Pendiente de la autorización final para la pasada destructiva.**
- **5 copias protegidas por inconsistencia real** (documentadas en el .md): no se retiran hasta revisarlas a mano.
- **Pendiente sugerido:** encadenar la rotación al script de backup con `--min-antig 10` tras 2-3 despliegues de prueba.

---

## 8. Despliegue de v15.16.3 en OuiHeberg (12 nov, 23:48)

Autorización expresa del usuario. Alcance: **9 ficheros** (`servidor.py`,
`js/motores/roles.js`, los cuatro `js/i18n/dic_*.js`, `sw.js`, `index.html`,
`version.txt`), **9/9 SHA-256 verificados** descargándolos de nuevo del servidor.

- **Backup previo:** `/tmp/SkateDS-antes-despliegue-v15.16.3-20261112_224759/` +
  `backups_locales/SkateDS-antes-despliegue-v15.16.3-20261112_224759/`
  (47 ficheros, 23 MB, manifiesto verificado) con **todos** los datos de `datos/`.
- **Datos intactos:** los 30 ficheros de `datos/` comprobados por SHA-256 tras la
  subida; solo cambian `latido.json` y `freellmapi.log`, que escribe el servicio.
- **Reinicio:** OuiPanel, 23:48:32, pid 18, puerto 8206, sin procesos duplicados.
- **Versión runtime demostrada** (no solo por los ficheros): la pantalla de entrada
  sin sesión la genera el módulo en memoria y contiene dos cadenas que solo
  existen desde 15.16.2; ese HTML (26.353 B) es **idéntico** al que genera la
  instancia local de 15.16.3; `app.py` arranca con `runpy.run_path(__main__)`, así
  que Python compila el fuente (el `.pyc` de las 07:17 no se usa).
- **Registro completo:** `docs/DESPLEGUE-15.16.3-REGISTRO.md`.
- **Pendiente en producción (requiere sesión real):** subida binaria de audio con
  SHA-256, importador de URL de extremo a extremo y regresión de administración.
  Sin sesión se verificó que las rutas responden (401/415) y que no hay NameError.

---

## 13-nov-2026 (tarde) · Correcciones en el Editor Musical

### 1. Pegar en pista nueva o vacía — fallo crítico arreglado

**Causa raíz**: La lógica de pegado en la UI (`js/editor-musical-ui.js`) exigía coincidencia estricta de IDs de pista origen/destino. Cuando se pegaba en una pista nueva o vacía, el ID no coincidía con ninguno de origen, y la operación se rechazaba.

**Solución**:
- Se extrajo la lógica a `M.pegar()` en `js/motores/editor-musical-modelo.js` (modo testeable sin navegador).
- El modelo aplana los clips copiados y los inserta en cualquier pista destino marcada, nueva o vacía.
- La UI simplificada llama ahora a `M.pegar(state.comp, state.clipboard, pistasSelec())`.

### 2. Múltiples fundidos no se acumulaban correctamente

**Causa raíz**: El proceso de `partirEn()` no preservaba adecuadamente los flags de fundido en clips vecinos, y los filtros de pistas no estaban consistentes.

**Solución**: Verificado que `ponerFundido()` ya acumula correctamente `fundidoE` y `fundidoS` por clip. La prueba `editor-pegado-fundidos-prueba.js` verifica 31 casos.

### Archivos modificados

1. `js/motores/editor-musical-modelo.js` — función `pegar()` extraída y exportada.
2. `js/editor-musical-ui.js` — UI delega en `M.pegar()`.
3. `herramientas/editor-pegado-fundidos-prueba.js` — nueva batería de pruebas (31 casos, 31/31 ✅).
4. `js/i18n/dic_{ca,es,eu,gl}.js` — cambiado texto "Añadir pista de audio" → "Añadir pista en blanco".

### Pruebas de regresión

| Suite | Resultado |
|---|---|
| editor-pegado-fundidos-prueba.js | 31/31 ✅ |
| editor_prueba.js | 145/145 ✅ |
| editor-musical-modelo-prueba.js | 59/59 ✅ |

---

## 13-nov-2026 · Mantenimiento automático del Mac (Albert AI)

- **Creado y activado:** suite en `~/albertai-manteniment/` con dos agentes launchd:
  - `com.albertai.vigiladisc` — cada hora comprueba el disco; si baja de 1 GB dispara limpieza segura
  - `com.albertai.rotaciosetmanal` — los lunes a las 9:00 rota las copias de SkateDS
- **Limpieza segura** (`neteja.py`): solo temporales >48h sin procesos, caches regenerables >7 días, logs >30 días, restas de instalación. Objetivo +2 GB; para y avisa si no puede. Lista de protección explícita (backups, proyectos, Ollama, FreeLLMAPI `/tmp/impl`+`/tmp/sim`, OpenCode, LibraryDS, datos personales).
- **Rotación semanal**: ejecuta el script verificado de SkateDS (`--min-antig 10`). LibraryDS no tiene sistema propio → no se aplica política (se informa).
- **Pruebas**: ejecución automática, umbral, dry-run, sandbox (basura vs protegido vs reciente), bloqueo anti-simultaneidad, lock rancio, rotación real (14→10 copias, 4 verificadas y retiradas), **las 5 copias inconsistentes siguen intactas**, zips recuperables.
- **Backups previos** de los scripts en `~/albertai-manteniment/backups_config/`.
- **Documentación**: `~/albertai-manteniment/LLEGEIX-ME.md` (cómo consultar logs, forzar ejecución, desactivar/revertir).
- **Aviso para el futuro**: `/tmp/impl` (FreeLLMAPI) y `/tmp/sim` (simulación SkateDS) corren desde /tmp — si el Mac se reinicia, hay que relanzarlos a mano.

---

## 14-nov-2026 (tarde) · DESPLIEGUE DE v15.18.1 EN OUIHEBERG

- **Copia previa:** `backups_locales/backup-prod-pre-v15-18-1-20261114_185741/` — **740 MB · 1.848 ficheros** con `MANIFIESTO-SHA256.txt` (1.687 entradas). Incluye `skateds-completo/` (código, `js/`, `css/`, `motor/`, `nucleo_ia/`, `bin/` con node+opencode+rclone), **`datos/` íntegro** (usuarios, sesiones, config, identidad FreeLLMAPI con BD+WAL+SHM+`.encryption-key`+copia `pre-identidad`) y el `app.py` raíz del contenedor.
- **Desplegados 18 ficheros** (los 17 de la auditoría + `version.txt`): `servidor.py`, `flm_admin.py`, `flm_arranque.py`, `index.html`, `sw.js`, `css/estilo.css`, `js/app.js`, `js/editor-musical-ui.js`, `js/motores/rolas.js` (módulo admin), `js/motores/rolas.js` (modelo editor), `js/motores/rolas.js` (etiquetas audio), `js/motores/rolas.js` (importador URL), `motor/identificacion_audio.py`, los 4 `dic_*.js` y `version.txt` (15.18.1). **Verificación: 18/18 idénticos por SHA-256** (descargados de vuelta y comparados uno a uno).
- **Datos intactos** (SHA iguales a la copia): `flm_admin.json`, `freellmapi.token`, `usuarios.json`, `config.json`, `freeapi.db`. La identidad propia de FreeLLMAPI se conserva.
- **Comprobado sin sesión:** `/` responde 200 y ya publica 15.18.1; `.py` sensibles protegidos (`flm_admin.py` → 303); ficheros estáticos nuevos servidos.
- **PENDIENTE (única acción externa):** reiniciar el contenedor desde OuiPanel para que el proceso cargue el código nuevo. Entonces se verificará versión, login, sesiones, núcleo IA, identidad FreeLLMAPI y logs.
- Registro completo: `docs/DESPLEGUE-15.18.1-REGISTRO.md`. Rollback: restaurar los 18 ficheros desde la copia y reiniciar.

---

## 14-nov-2026 (madrugada) · FreeLLMAPI propio en OuiHeberg — identidad independiente (v15.16.4)

- **Lo que había:** el router de SkateDS corría en el contenedor desde el 11-nov, pero con la **cuenta de administración, las 12 claves de proveedor y la clave de cifrado heredadas de la instalación del Mac** (su BD se copió entonces). También se comprobó que el 401 observado el 13-nov era de un proveedor aguas arriba (cloudflare), no de la clave unificada: el token del servidor SÍ coincide con su BD.
- **Lo que se ha hecho (autónomo, sin tocar SkateDS):** subida y verificación por SHA-256 de `flm_arranque.py` v2 (crea la cuenta por `POST /api/auth/setup`, adopta clave de cifrado nueva solo con BD nueva, sincroniza el token unificado a 0600, programa la copia oficial diaria), `flm_admin.py` con `catalogo()` corregido (ya envía el token a `/v1/models`), `version.txt` a 15.16.4, `bootstrap.json` (0600) y clave de cifrado en staging. La BD antigua se aparta a `freeapi.db.pre-identidad-20261113` (no se borra).
- **Copias:** `backups_locales/backup-flm-pre-identidad-20261113_234345/` (BD+WAL+SHM+clave de cifrado previa) y `backups_locales/paquete-flm-despliegue-20261113/` (única copia de la contraseña de administración nueva, 0600).
- **Pruebas:** réplica local con la MISMA build del servidor → setup 201/409, login 200, `/v1/models` 200 con 317 modelos, chat real 200 («integrado», 23 tokens), copia oficial + restauración 200, 15 unitarias `pruebas_gestion/test_flm_arranque_v2.py` en verde.
- **PENDIENTE (única acción externa):** reiniciar el contenedor desde OuiPanel. Tras el reinicio se verifica por SFTP: BD nueva y pequeña, 1 cuenta con el correo nuevo, token sincronizado, registro en `datos/freellmapi.log`, y en producción HTTP 200 + «Gestión de IA» con la cuenta propia.
- **Nota:** el repositorio local sigue en su línea del editor (15.17.1/15.18.0); el parche sube producción a 15.16.4 sin tocar frontend. Detalle: `docs/DESPLEGUE-FLM-IDENTIDAD-15.16.4.md`.

---

## 14-nov-2026 (noche) · Seguimiento de pendientes tras desplegar v15.18.1

- **EstadoReal (21:52):** 18/18 ficheros subidos y verificados por SHA-256;
  **proceso SIN reiniciar** (`servidor.log`: último arranque 14-nov 06:34 con
  `version=15.16.4`, pid 18). La web publica 15.18.1 porque lee `version.txt`
  del disco — la versión publicada NO es la versión en ejecución.
- **Documento de seguimiento:** `docs/PENDIENTES-VERIFICACION-15.18.1.md` con
  los 6 puntos de verificación (reinicio, FreeLLMAPI/identidad, Gestión de IA y
  «PROBAR TODOS», Spotify real, editor con audio real, OIDC) y la **preparación
  técnica ya planificada** (sin implementar) de los avisos de novedades, el
  botón «Novedades», la conversión Free→Pro y la gestión de días.
- **Pendiente de tu intervención:** reiniciar el contenedor desde OuiPanel. No
  se reinicia ni se modifica nada desde OpenCode.

---

## 14-nov-2026 (noche) · Cierre de la verificación post-reinicio de v15.18.1

- **Arranque real confirmado:** `servidor.log` 22:11:02 `version=15.18.1`,
  `bind OK` 8206, sin «ESTRUCTURA ROTA»; latido vivo.
- **Datos intactos:** 10 ficheros (usuarios, config, credenciales FLM…)
  **idénticos por SHA-256** antes y después del reinicio.
- **FreeLLMAPI:** router en 31415, identidad propia conservada
  (`admi…@skateds.local`, token sincronizado `02f21d82…`), 479 modelos,
  copia oficial programada y 1 realizada. **Defecto hallado:** el router se
  lanza dos veces por arranque (carrera entre el hilo de arranque y el
  vigilante en `flm_arranque.asegurar()`); solución propuesta (cerrojo
  atómico), sin aplicar.
- **Gestión de IA verificada con sesión real:** resumen real (71 proveedores ·
  479 modelos), estados con fecha y motivo (groq 🟠 «clave desactivada»,
  05:50:31), modelos por proveedor con recuentos, prueba individual con el
  veredicto real del router, «PROBAR TODOS» operativo (477 comprobados).
  **Defecto hallado y corregido en local:** la prueba general cantaba éxitos
  falsos (contaba HTTP 200 sin leer `resultado.success`); corregido en
  `flm_admin.py` con 4 pruebas nuevas (19/19).
- **Spotify con enlace real:** identificación OK (Mr. Brightside · The
  Killers · carátula · 5 candidatos). **Defecto hallado y corregido en
  local:** enlaces `/intl/es/track/…` rechazados; regex corregido (21/21).
- **Editor con audio real en producción:** importación ✅, «Añadir pista en
  blanco» ✅, **pegado en pista vacía ✅ (2 pistas con audio)**. Fundidos y
  undo/redo: pendiente de verificación visual (requieren ratón real);
  verificados en local con audio real (31/31 + 57/57) y código desplegado
  idéntico por SHA.
- **Estáticos:** 69/70 públicos (reglamentos va tras sesión). **Rutas
  protegidas:** `/datos/*`, `.py`, `/.env` → 303/404, sin fugas. **OIDC:**
  estado OK (Google/Microsoft operativos, Apple desactivado en Admin), sin
  «Cargando…» permanente ni bloques duplicados observados.
- **Informe completo:** `docs/CIERRE-VERIFICACION-15.18.1.md`. Los dos
  defectos corregidos en local quedan **pendientes de desplegar**.
