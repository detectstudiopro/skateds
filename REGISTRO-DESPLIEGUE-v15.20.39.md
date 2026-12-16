# Registro de despliegue — SkateDS v15.20.39

**Fecha:** 2026-12-11
**Servicio:** OuiHeberg **#75383** («SkateDS», Python Alpha 3.13)
**SFTP:** `gm08-dc04.ouiheberg.com:2022`, usuario `f5suqrs7.a721612f`
**Raíz:** `/skateds` · **Datos:** `/skateds/datos`
**Puerto:** 8206 · **URL:** https://skateds.duckdns.org

> Este es el servidor de SkateDS. **No** es el de LibraryDS
> (`gm59-mrs.ouiheberg.com`, usuario `f5suqrs7.a31c7d6c`, `/LibraryDS-OuiHeberg`).

## Método

El documentado en LibraryDS (`PROCEDIMIENTO-DESPLIEGUE-SFTP-OUIPANEL.md`):
comandos SFTP por **stdin**, `SSH_ASKPASS_REQUIRE=force`, y verificación
**descargando y comparando MD5** (el protocolo no tiene hash remoto).

Dos trampas encontradas en esta pasada:

1. `sftp -b` desactiva la autenticación por contraseña en OpenSSH 9.9.
2. `put sub/dir/fichero` **aplana la ruta** (sube a `./fichero`). Hay que
   `cd` a la carpeta remota y subir por nombre. Igual pasa con `rm` y `ls`:
   **solo aceptan un argumento** por línea.

## Ficheros subidos (10 código + 1 clave)

| Fichero | Bytes | MD5 verificado |
|---|---:|---|
| `servidor.py` | 820211 | ✅ |
| `index.html` | 104633 | ✅ |
| `version.txt` | 9 | ✅ |
| `js/app.js` | 971338 | ✅ |
| `js/motores/ia_proveedores.js` | 6204 | ✅ |
| `js/motores/roles.js` | 236483 | ✅ |
| `js/i18n/dic_es.js` | 245688 | ✅ |
| `js/i18n/dic_ca.js` | 245892 | ✅ |
| `js/i18n/dic_eu.js` | 247707 | ✅ |
| `js/i18n/dic_gl.js` | 242678 | ✅ |
| `datos/ia_runcomputer.key` | 48 (`0600`) | ✅ |

Antes de subir se guardó copia de los 10 ficheros de producción en
`.../skds-prod/antes/` y se comprobó por AST que `servidor.py` local es
**semánticamente** producción + los cambios de esta versión (la diferencia de
texto es reformateo; no desaparece ninguna función ni constante).

El primer `put` dejó copias planas en `/skateds/`; se borraron una por una.

## Cambios de la versión

Ver `CHANGELOG.md` (2026-12-11): proveedor Runcomputer (2 modelos gratuitos),
y tres fallos latentes corregidos (`funcion=tarea` en `_ia_candidato`,
`self.headers` en 13 funciones de módulo, FreeLLMAPI sin credencial).

## Pendiente

- Reinicio en OuiPanel (lo hace el usuario), puerto 8206.
- Verificación posterior: versión servida, cadena/panel con Runcomputer y una
  generación real.

## Verificación tras el reinicio (2026-12-11)

| Prueba | Resultado |
|---|---|
| `version.txt` servido | **15.20.39** → luego **15.20.40** |
| `index.html` | `?v=15.20.39/40` y opción `selRuncomputer` / `selFreeinference` |
| `js/app.js` / `ia_proveedores.js` | contienen Runcomputer (4 / 3 menciones) |
| `/api/admin/ia/fuentes` | `runcomputer · credencial presente` |
| `/api/admin/ia/comprobar` | «credencial válida (61 modelos)» |
| Modelos en el panel | `deepseek-v4.1-flash-1017`, `subq-savant-1.4-free` (en pruebas) |
| Generación real (`proveedor: runcomputer`) | ✅ `deepseek-v4.1-flash-1017`, respuesta correcta |
| Generación con **«auto»** | ✅ respondió (antes daba 502 por el `NameError`) |

## v15.20.40 — FreeInference

| Prueba | Resultado |
|---|---|
| Ficheros + clave | 11/11 MD5 idénticos (clave 47 B, `0600`) |
| `version.txt` | **15.20.40** |
| `/api/admin/ia/fuentes` | `freeinference · credencial presente` |
| `/api/admin/ia/comprobar` | «credencial válida (5 modelos)» |
| Modelo en el panel | `glm-5.3-flash` (en pruebas) |
| Generación real | ✅ `glm-5.3-flash` en **0,95 s** |
| «auto» | ✅ sigue respondiendo |
