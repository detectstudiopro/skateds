# Rotación de copias de seguridad — SkateDS

**Creado:** 12-nov-2026 · **Autor:** Albert AI (OpenCode) · **A petición de:** Albert

## 1. Qué es

`backups_locales/` acumulaba una copia por cada despliegue (hoy: **79 carpetas, ~1,7 GB**) y no paraba de crecer. Este sistema aplica una política fija:

> **Se conservan en activo las 5 copias más recientes. Las antiguas se comprimen y verifican antes de retirarse del directorio activo.**

## 2. Dónde está todo

| Qué | Dónde |
|---|---|
| Script principal | `~/MusicDetectStudio/scripts/rotar_backups.py` |
| Envoltorio cómodo | `~/MusicDetectStudio/scripts/rotar-backups.sh` |
| Copias protegidas (zips) | `~/Backups-Comprimidos/AlbertAI-20261112/SkateDS-rotacion/` |
| Registro de cada ejecución | `…/SkateDS-rotacion/rotacio.log` |
| Estado acumulado | `…/SkateDS-rotacion/rotacio-estat.json` |
| Manifiesto por copia retirada | `…/SkateDS-rotacion/<nombre>.manifest.json` |

## 3. Cómo se ejecuta

```bash
# Simulación: explica QUÉ haría, sin tocar nada (recomendado siempre primero)
~/MusicDetectStudio/scripts/rotar-backups.sh --dry-run -v

# Ejecución real (protege, verifica y retira)
~/MusicDetectStudio/scripts/rotar-backups.sh

# Otras opciones útiles
~/MusicDetectStudio/scripts/rotar-backups.sh --keep 8      # cambiar cuántas conserva
~/MusicDetectStudio/scripts/rotar-backups.sh --min-antig 10 # minutos para dar una copia por estable
```

## 4. Qué hace el script (y qué NO hace nunca)

**Hace:**
1. Detecta todas las carpetas de copia del directorio
2. Verifica cada una contra su `SHA256SUMS.txt` (excluyendo la línea auto-referencial del propio manifiesto, que es inválida por construcción)
3. **Protege y NO retira**:
   - copias modificadas en los últimos 5 min (pueden estar escribiéndose)
   - copias cuyo manifiesto no concuerda (contenido alterado o incompleto)
4. Ordena las válidas por fecha de modificación y conserva las 5 más nuevas
5. Del resto: crea `<nombre>.zip` en la carpeta de rotación, comprueba el zip, lo extrae en temporal, **compara SHA-256 de todos los archivos**, escribe el manifiesto JSON y **solo entonces borra el original**
6. **Nunca sobrescribe** un zip existente: si el nombre ya está, crea `<nombre>_v2.zip`
7. Es **idempotente**: ejecutarlo otra vez no duplica ni borra nada
8. Registra todo en `rotacio.log`

**Nunca:** borra sin verificación · sobrescribe · toca copias en escriptura · toca producción/LibraryDS/IA · ejecuta nada remoto.

## 5. Cómo restaurar una copia

```bash
# 1. Ver qué copias hay y de dónde vienen
ls -la ~/Backups-Comprimidos/AlbertAI-20261112/SkateDS-rotacion/

# 2. Extraer (los zips guardan rutas relativas a la copia)
mkdir -p /tmp/restaurar
ditto -x -k ~/Backups-Comprimidos/AlbertAI-20261112/SkateDS-rotacion/<nombre>.zip /tmp/restaurar

# 3. Verificar contra el manifiesto
cat ~/Backups-Comprimidos/AlbertAI-20261112/SkateDS-rotacion/<nombre>.manifest.json

# 4. (Opcional) devolverla al directorio activo
cp -R /tmp/restaurar/<nombre> ~/MusicDetectStudio/backups_locales/
```

## 6. Estado actual (12-nov-2026)

| | |
|---|---|
| Copias en el directorio | 79 |
| Política por defecto | conservar 5 |
| Dry-run (simulación) | conserva 10 (5 + 5 protegidas por inconsistencia real) · **retiraría 69** |
| Espacio recuperable estimado | ~1,5 GB (de ~1,7 GB que ocupa) |
| ⚠️ Copias protegidas con razón | 5 (ver abajo) |

**Las 5 protegidas (el script las respeta: no se tocan):**
| Copia | Motivo |
|---|---|
| `pre_mision_rediseno_20261107_001210` | 4 archivos difieren del manifiesto |
| `pre_incidencias_v15_20261107_064758` | 4 archivos difieren |
| `post_mision_rediseno_v15_0_1_20261107_050411` | 4 archivos difieren |
| `pre_v15_11_1_20261110` | `verificar.py` difiere |
| `pre_v15_12_1_20261110_225610` | falta `LO-QUE-HAY-AHORA.txt` (copia incompleta) |

> Acción recomendada para esas 5: revisarlas a mano. Si se confirman como restos de ediciones posteriores a la copia, se pueden retirar con `--force` (previo aviso) o dejarlas: apenas suman ~90 MB entre las tres grandes.

## 7. Integración con los despliegues

Las copias las crean **scripts manuales** (`backup-remoto-v15-X.sh`, uno por versión) que tú lanzas antes de desplegar: descargan por SFTP, escriben `SHA256SUMS.txt` y dejan la copia en `backups_locales/<pre_|post_>…`.

**Recomendación (todavía NO automatizada, como pediste):** encadenar al final de cada script de backup:

```bash
~/MusicDetectStudio/scripts/rotar-backups.sh --min-antig 10
```

Así la rotación corre sola justo después de crear la copia nueva, con 10 min de margen para que la copia recién creada nunca sea candidata. **Antes de automatizarlo, ejecutarlo 2-3 despliegues seguidos en manual y confirmar que nunca toca la copia recién creada.**

## 8. Reversión

- Los originales solo desaparecen cuando su zip verificado existe: `ditto -x -k` listo en el punto 5.
- El script y los zips viven en `~/Backups-Comprimidos/AlbertAI-20261112/SkateDS-rotacion/`, fuera del directorio rotado.
- Si algo va mal: `rotacio.log` dice exactamente qué se hizo, cuándo y con qué hashes.
