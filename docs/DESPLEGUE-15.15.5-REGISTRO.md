# Registro del despliegue de SkateDS v15.15.5

**Fecha:** 12 nov 2026 · **Autorización:** expresa del usuario.
**Resultado: exitoso. Versión activa en producción: 15.15.5.**

## 1. Copia de seguridad previa

| Dato | Valor |
|---|---|
| Copia remota (SFTP, solo lectura) | `/tmp/backup-previo-v15-15-5-20261112_070012` |
| Copia duradera | `backups_locales/pre_v15_15_5_20261112_070012` |
| Contenido | `servidor.py` (567.104 B), `version.txt`, `sw.js`, `index.html`, `ESTADO-ANTES.txt` (47 líneas) y manifiesto `SHA256SUMS.txt` |
| Verificación | SHA-256 de la copia == SHA-256 del remoto antes de sobrescribir ✓ |

## 2. Archivos transferidos y verificados

| Fichero | Bytes | SHA-256 remoto == local |
|---|---|---|
| `skateds/servidor.py` | 567.707 | ✓ |
| `skateds/version.txt` | 7 | ✓ |
| `skateds/sw.js` | 6.477 | ✓ |
| `skateds/index.html` | 94.233 | ✓ |

Comprobación estructural sobre el fichero **remoto**: `Manejador` con 166
métodos, `do_GET`/`do_POST`/`end_headers` dentro, hilo auxiliar con el puerto
por argumento y sin `NameError` posible.

## 3. Resultado tras el reinicio (OuiPanel)

| Comprobación | Resultado |
|---|---|
| `GET /` | HTTP 200 (25.391 B = página dinámica, no el estático de 94.233) |
| Versión en la página | **15.15.5** |
| `GET /api/oidc/estado` | HTTP 200 JSON (proceso real, no el estático) |
| `POST /api/rol` | HTTP 401 JSON («sesión no válida») — **no 501** |
| `POST /api/salir` | HTTP 200 JSON |
| `Cache-Control: no-store` | presente (cabecera de nuestra app) |
| `datos/servidor.log` | `bind OK puerto=8206` · **«hilo del puerto del panel arrancado»** · 0 «ESTRUCTURA ROTA» |
| `datos/latido.json` | `{"version":"15.15.5","pid":18,"puerto":8206,"escuchando":true}` y avanza cada 60 s |
| LibraryDS | HTTP 200 (no tocado) |

## 4. Rollback (no fue necesario)

```bash
cd prod-v15-14-2
./revertir-v15-15-2.sh /tmp/backup-previo-v15-15-5-20261112_070012
# → reiniciar en OuiPanel
```

Devuelve los 4 ficheros a 15.15.4 y retira `flm_arranque.py`. No toca datos,
credenciales ni LibraryDS.

## 5. No alterado

- Datos de usuarios, sesiones, credenciales ni configuraciones (solo se
  escribieron las 4 rutas de código).
- LibraryDS, NucleoIA y GestionIA.
- Copia de Google Drive.
