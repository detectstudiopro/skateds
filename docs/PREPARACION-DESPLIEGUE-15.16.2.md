# SkateDS v15.16.2 — preparación para despliegue (SIN desplegar)

**Estado:** código corregido, versionado y probado **en local**.
**Producción:** intacta. Nada transferido, nada reiniciado.
**Requiere:** autorización expresa para ejecutar la transferencia y el reinicio.

---

## 1. Alcance del despliegue

Ficheros de código que habría que subir (nada más):

| Fichero | SHA-256 (16) | Qué cambió |
|---|---|---|
| `servidor.py` | `68aa33e192626795` | recuperación en los dos registros, contraseña para cuentas por correo, entrada con correo+contraseña, recuento de admins, revocación de sesiones, prueba caducada, pantalla de recuperación, versión |
| `js/motores/roles.js` | `a82a15ae0199a406` | `#us-confirmar` creado, borrar sin silencio y con aviso, «cambiar clave» con cuenta y clave |
| `js/i18n/dic_es.js` | `a779c0f18b707f8a` | 5 claves nuevas/corregidas |
| `js/i18n/dic_ca.js` | `fe216bb1949b7340` | ídem |
| `js/i18n/dic_eu.js` | `dfb4f3cbc8652589` | ídem |
| `js/i18n/dic_gl.js` | `ff92209aa05dc5cd` | ídem |
| `sw.js` | `1d218b11bc0d505d` | VERSION 15.16.2 |
| `index.html` | `da3d663c943d5d22` | 73 etiquetas `?v=15.16.2` |
| `version.txt` | `4dada403b749f29e` | 15.16.2 |

**No se sube:** `datos/` (ni usuarios, ni contraseñas, ni `smtp.json`),
`flm_admin.py`, `motor/`, `biblioteca/`, `backup.py`, `requirements.txt`,
pruebas ni documentación.

---

## 2. Comprobaciones hechas antes de proponerlo

- `python3 -m unittest discover -s pruebas_gestion` → **40/40**.
- `python3 herramientas/verificar.py` → resultado completo en
  `docs/INCIDENCIAS-ADMIN-USUARIOS-15.16.2.md` §D.
- Prueba real de correo con `albert.ruiz.alonso@gmail.com`: dos envíos, código
  recibido y consumido, entrada con la contraseña nueva.
- Navegador real: borrado con pregunta, cambio de clave, bloqueo/desbloqueo y
  aislamiento de permisos.
- Los ficheros de 15.16.1 que ya están en disco en OuiHeberg son la base; los
  SHA de esta tabla son de la copia local de 15.16.2.

---

## 3. Procedimiento (a ejecutar solo con autorización)

1. **Copia de producción previa** (obligatoria, como en despliegues anteriores):
   `SkateDS-antes-despliegue-v15.16.2-<fecha>` por SFTP, con manifiesto SHA-256
   y verificación de restaurabilidad. No sobrescribir
   `/tmp/SkateDS-antes-despliegue-v15.16.1-20261112`.
2. **Transferencia** de los 9 ficheros de la tabla 1 a `/skateds/` (los
   diccionarios a `/skateds/js/i18n/`).
3. **Verificación SHA-256** descargando cada fichero y comparando con la tabla.
4. **Reinicio controlado** desde OuiPanel (como el del 2026-11-12 11:47).
5. **Validación en producción:**
   - versión servida = 15.16.2 (index.html y `_v`);
   - entrada normal, código de acceso y recuperación;
   - borrado de una cuenta de prueba (nunca la real hasta haber acabado);
   - bloqueo/desbloqueo con sesión abierta;
   - `free` sin acceso a la administración (403);
   - persistencia tras recargar.

---

## 4. Reversión

Restaurar desde la copia del paso 1 los ficheros que se hubieran sustituido y
reiniciar. `datos/` no se toca en ningún sentido: la contraseña de una cuenta
vive hasheada con su sal, así que volver atrás no deja a nadie sin acceso (la
cuenta por correo sigue entrando con su código de un solo uso).

Detalle completo: `docs/INCIDENCIAS-ADMIN-USUARIOS-15.16.2.md` §F.
