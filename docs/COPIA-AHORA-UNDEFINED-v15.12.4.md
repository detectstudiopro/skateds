# «✅ undefined» en «Hacer copia ahora» — diagnóstico y corrección

**Fecha:** 11 nov 2026 · **Producción afectada:** v15.12.3 · **Corregido en:** v15.12.4
(preparado, sin desplegar)

## Síntoma

Al pulsar «Hacer copia ahora» en Administración → Copias aparece **«✅ undefined»**.

## ¿Se creó la copia? NO

Comprobado en producción (solo lectura):

- **no existe `backup_log.json`** en `/skateds/` → `backup.ejecutar()` nunca se llamó;
- **no existe `.backup_tmp/`** → no se llegó a recolectar nada;
- `datos/config.json` tiene `backup: {activo: false, destino: ""}` → tampoco se había
  guardado la configuración.

## Causa raíz (dos defectos encadenados)

**1. El panel ignoraba el método de la petición.** El helper del panel era
`function post(ruta, datos)` —dos parámetros— mientras las llamadas pasan un tercero
(`post("api/admin/backup", datos, "PUT")`). El servidor decide la rama por la cabecera
**`X-Metodo`**, que nadie mandaba: toda petición a `/api/admin/backup` caía en la rama de
«ver el estado», que responde `{ok: true, backup: …}` **sin `resumen`** → «✅ undefined», sin
haber hecho ninguna copia. Y «Guardar» tampoco guardaba: por eso el destino seguía vacío.

**2. `backup.py` leía la configuración del sitio equivocado.** `_cifrado_config()` abría
`BASE/config.json` (junto al código) pero la app la guarda en **DATOS**
(`/skateds/datos/config.json`). Aunque se guardara, este módulo veía la configuración
VACÍA: el panel enseñaba los valores por defecto y `ejecutar()` habría dicho «no hay destino
configurado» teniéndolo puesto.

## Corrección (mínima, 6 ficheros)

| Fichero | Cambio |
|---|---|
| `js/motores/roles.js` | `post(ruta, datos, metodo)` manda el método lógico en `X-Metodo` (en el cable siempre POST, que es lo único que el servidor implementa); el aviso ya no puede mostrar `undefined` |
| `servidor.py` | si no viene `X-Metodo`, se usa el método HTTP real (la API funciona también desde curl) |
| `backup.py` | `_cifrado_config()` lee `DATOS/config.json` primero y `BASE/config.json` como respaldo |
| `version.txt`, `sw.js`, `index.html` | versión 15.12.4 y caché |

**No se tocan** credenciales, datos de usuario, binarios ni la configuración de cifrado,
contraseña o rotación: la que haya se conserva (lo que se arregla es cómo se lee).

## Pruebas hechas

| Comprobación | Resultado |
|---|---|
| «Hacer copia ahora» con y sin `X-Metodo` | entra en la rama de **acciones** (devuelve `error` de rclone en local, no `{ok:true}`) |
| «Guardar» con `X-Metodo: PUT` | **persiste** y el panel lo ve al abrir |
| «Guardar»/«Hacer copia ahora» en el **navegador** | el panel manda `X-Metodo: PUT` y `X-Metodo: POST`; **no aparece «undefined»** |
| `backup_rclone_prueba.py` | 13/13 |
| `drive_oauth_prueba.py` | 58/58 |
| `drive_callback_http_prueba.py` | 21/21 |

## Después de desplegar (importante)

Como la configuración real nunca se guardó, **hay que ponerla una vez** (ya funcionará):

1. Administración → Copias → destino `drive:skateds`, contraseña de cifrado, 168 h,
   retención 3 → **Guardar** (comprobar que al recargar sigue puesto).
2. **«Hacer copia ahora»** → debe salir «✅ Copia correcta. N archivos subidos a
   drive:mds/skateds…».
3. «Comprobar la conexión» y, cuando toque, la **restauración real** de la copia.

## Despliegue y reversión

```bash
cd /Users/albertruiz/MusicDetectStudio/prod-v15-9-1
./transferir-v15-12-4.sh      # 6 ficheros
./verificar-v15-12-4.sh       # tamaño + MD5 de esos 6
# → reiniciar en OuiPanel
```

Copia previa: `backups_locales/previo_v15_12_4_<fecha>` (los 6 ficheros de la v15.12.3, con
SHA-256 verificado). Reversión: `./revertir-v15-12-4.sh <copia>` + reinicio.
