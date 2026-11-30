# Gestión de IA (FreeLLMAPI) en el panel de Administración — v15.18.1

**Estado actualizado 2026-11-14 (v15.18.1):** implementado y probado en
local (110/110 en `pruebas_gestion/`, 10 de seguridad contra el servidor real).
El despliegue en OuiHeberg de la identidad propia del router está en
`docs/DESPLEGUE-FLM-IDENTIDAD-15.16.4.md`.

**Correcciones y funciones de esta versión:**

| Función | Ruta | Qué hace de verdad |
|---|---|---|
| Estado real de proveedores | `GET /api/admin/flm/claves` | Salud del router (`/api/keys`) traducida a VERDE/AMARILLO/ROJO |
| Prueba general | `POST /api/admin/flm/prueba/iniciar` | Comprueba cada modelo activo con concurrencia 3 |
| Progreso de la prueba | `GET /api/admin/flm/prueba/estado` | Avance y último resultado (persistido en `datos/flm_pruebas.json`, 0600) |

**Reglas de estado (del dato del router, nunca deducido):**
· **VERDE**: el router vio funcionar alguna clave de ese proveedor.
· **ROJO**: todas fallan por autenticación (401/403, o `invalid`/`revoked`).
· **AMARILLO**: sin comprobar, enfriándose, desactivada, o fallo del
  proveedor que no es de la clave (timeout, cuota puntual).
Un corte del proveedor NO se pinta como clave muerta; una clave guardada y
nunca comprobada NO se pinta como válida.

**Orden de «IA en tiempo real» (obligado):** 🟢 operativas → 🟠 en pruebas /
sin verificar → 🔴 caídas. Los estados se alimentan de pruebas reales: cada
`POST /api/admin/flm/modelo/probar` y cada prueba general anotan el
resultado en `datos/ia_tiempo_real.json`.

**Interfaz:** los modelos se gestionan con desplegable de proveedor →
desplegable de modelos de ese proveedor (+ filtro de texto), y un botón
general «PROBAR TODOS LOS MODELOS» con progreso. Catálogos grandes no
obligan a hacer scroll por cientos de filas.

## Qué se ha añadido

Un desplegable nuevo en Admin, **«Gestión de IA»**, que administra el
FreeLLMAPI **de SkateDS** (el que corre en `127.0.0.1:31415` dentro de su
propio contenedor). No hay instalación central compartida y no toca nada de
LibraryDS ni de NucleoIA.

## Interfaz real utilizada (comprobada en el código del router)

| Operación | Ruta real de FreeLLMAPI |
|---|---|
| Iniciar sesión | `POST /api/auth/login {email, password}` → `{token}` |
| Proveedores y claves | `GET /api/keys/providers` |
| Alta de clave | `POST /api/keys {platform, key, label}` |
| Edición/baja | `PATCH /api/keys/:id` · `DELETE /api/keys/custom/:id` |
| Modelos | `GET/POST /api/models`, `PATCH/DELETE /api/models/:id` |
| Prueba real de modelo | `POST /api/models/:id/test` |
| Catálogo que ve SkateDS | `GET /v1/models` (clave unificada) |

No se ha inventado ningún endpoint ni se han modificado ficheros internos del
router: todo se hace por su API.

## Rutas nuevas en SkateDS (todas con sesión de administrador)

```
GET  /api/admin/flm/estado
GET  /api/admin/flm/proveedores
GET  /api/admin/flm/modelos
POST /api/admin/flm/credenciales      # usuario/contraseña → datos/flm_admin.json (0600)
POST /api/admin/flm/clave             # alta de API Key
POST /api/admin/flm/clave/editar      # editar o desactivar
POST /api/admin/flm/clave/baja
POST /api/admin/flm/modelo            # alta manual
POST /api/admin/flm/modelo/editar     # activar/desactivar
POST /api/admin/flm/modelo/probar     # prueba real
POST /api/admin/flm/modelo/baja
GET/POST /api/admin/flm/asignar       # modelo por función
```

## Seguridad

- Sin sesión de administrador, la app **redirige al login** (comprobado con
  pruebas); no se filtra ningún dato.
- Las API Keys **nunca** se devuelven al navegador ni se registran: sólo
  metadatos (plataforma, etiqueta, activa, nº de modelos).
- Credenciales de administración en `datos/flm_admin.json` (0600, dentro de
  SkateDS). El token de sesión vive sólo en memoria.
- Todo valida entradas en el servidor; un fallo del router degrada con un
  mensaje comprensible y **no** interrumpe el funcionamiento normal de SkateDS.

## Asignación por función

Se guarda en la configuración de SkateDS (`ia.flm_modelos`), no en el router:
así cada aplicación elige las suyas sin afectar a las demás. Sin asignación se
usa «auto», exactamente como antes.

## Archivos

| Fichero | Qué es |
|---|---|
| `flm_admin.py` | cliente de la API de administración del router |
| `servidor.py` | 12 rutas nuevas (todas con `_requiere_admin`) + `ia_modelo_para` |
| `js/motores/roles.js` | desplegable «Gestión de IA» y su lógica |
| `js/i18n/dic_es|ca|eu|gl.js` | 36 claves por idioma |
| `pruebas_gestion/test_gestion_flm.py` | 11 pruebas |

## Limitaciones reales

- La lista de claves del router es agregada por proveedor (`GET
  /api/keys/providers`): se ve cuántas hay y cuántas activas, no sus valores
  (el router tampoco los expone).
- «Refrescar catálogo» automático lo hace el router cada 12 h; no hay ruta
  oficial para forzarlo, y la interfaz lo dice en vez de simularlo.
- El acceso de administración hay que configurarlo una vez (usuario y
  contraseña del panel de FreeLLMAPI) desde la propia sección.
