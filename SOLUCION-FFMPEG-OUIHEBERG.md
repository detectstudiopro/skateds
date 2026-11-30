# Solución a la instalación de FFmpeg en OuiHeberg — SkateDS v15.9.1

**Fecha:** 9 de noviembre de 2026
**Asunto:** el arranque del 9 nov falló al instalar `imageio-ffmpeg==0.8.1` (rueda de 68 MB cortada a los 52,2 MB). Aquí están la causa, las alternativas técnicamente viables en este contenedor, la solución recomendada, los cambios, las pruebas y la reversión.
**Estado:** preparado y ensayado en local. **No se ha tocado producción** (ni un byte de `datos/`, ni la clave NVIDIA, ni ningún fichero existente) y **FFmpeg NO está dado por instalado**.

---

## 1. Qué ha pasado exactamente

| Dato | Observación |
|---|---|
| `imageio-ffmpeg==0.8.1` | descarga cortada **siempre en el mismo punto: 52,2 MB de 68 MB** |
| Resultado de pip | `incomplete-download` tras **6 intentos** (5 reintentos + el inicial: el comportamiento por defecto de pip) |
| Arquitectura | `manylinux_2_28_x86_64` → **glibc** (no musl/Alpine) |
| Después del error | el arranque continuó y la app sirvió: `MusicDetectStudio sirviendo /home/container/skateds` |
| FFmpeg | **NO instalado** (ver §2) |
| SkateDS | funciona igual que ayer, con el aviso antiguo de «haría falta FFmpeg» |

### 1.1 La causa

El corte **determinista en el mismo byte** (52,2 MB una y otra vez) no es un fallo aleatorio de red: es un **límite duro de transferencia** en la red de salida del contenedor o en el propio paso de instalación del panel. Cualquier fichero por encima de ese umbral no se puede bajar en este contenedor, aunque se reintente.

¿Es un problema de yt-dlp o de la app? **No.** La app no descarga nada en el arranque: quien bajaba la rueda era el panel, con `pip install -r /requirements.txt`. Y la app arrancó igual: el fichero que falla es solo el binario de FFmpeg.

### 1.2 ¿Por qué la rueda pesa 68 MB? (dato que abre la solución)

Tamaños reales publicados en PyPI (medidos hoy):

| imageio-ffmpeg | rueda Linux x86_64 | FFmpeg que trae |
|---|---|---|
| 0.4.9 – 0.5.1 (`manylinux2010`) | **26,9 MB** | 4.2.2 |
| 0.6.0 – 0.7.0 (`manylinux2014`) | **29,5 MB** | **7.0.2** |
| 0.8.0 – 0.8.1 (`manylinux_2_28`) | **68,0 MB** | 7.x |

La 0.8.x metió en la misma rueda binarios para más plataformas; por eso pasó de 29,5 a 68 MB y se salió del umbral. Pero el binario que la app necesita de verdad es uno solo: **un FFmpeg estático para Linux x86_64 de unos 80 MB**, que comprimido dentro de una rueda son **29,5 MB**.

### 1.3 ¿Ha quedado algo medio instalado?

- **`imageio-ffmpeg`: no.** pip descarga a un temporal y solo escribe en `site-packages` cuando la descarga está completa. Falló la descarga, así que no hay nada instalado. Lo confirmaré de forma funcional tras el arranque (ver §5).
- **`certifi` y `yt-dlp`: da igual el estado en que estén**, y eso es bueno:
  - `yt-dlp` **viaja vendored en `skateds/motor/`** (12 MB, dentro del paquete desde antes): el importador de URL no depende del pip. `app.py` añade esa carpeta a `sys.path` antes de importar.
  - `certifi` solo fija los certificados raíz para las llamadas HTTPS salientes; si no está, Python usa los del sistema. No bloquea nada.
- No se puede mirar `site-packages` por SFTP (está **fuera** del chroot: la cuenta solo ve `/home/container/`), así que la comprobación fiable es funcional, no por listado.

---

## 2. ¿Está NVIDIA cargando el `servidor.py` nuevo? **Sí**

Tres piezas de evidencia, ninguna de las cuales depende de tener sesión:

1. **El panel instaló MI `/requirements.txt`.** Ese fichero no existía en producción antes de mi subida (la copia de seguridad previa lo comprobó: «NO ESTÁ»). Si el arranque lo ha leído e intentado instalar, el proceso arrancó **después** de mi transferencia (19:33 GMT).
2. **`app.py` lanza `servidor.py` desde disco con `runpy`** en el mismo arranque (la línea `MusicDetectStudio sirviendo /home/container/skateds` la imprime `servidor.py`, que ya estaba en disco en su versión nueva). Un arranque posterior a la subida = código nuevo en memoria.
3. **`/skateds/datos/ia_nvidia.key`** está en su sitio (70 bytes, permisos `-rw-------`, mtime 20:33) y la app arrancó sin errores: el módulo nuevo la leerá en la primera llamada.

No se puede demostrar desde fuera por una ruta anónima porque **todo lo de IA exige sesión de administrador** (comprobado: `/api/ia`, `/api/ia/catalogo`, `/api/compositor/ia/estado`, `/api/admin/ia/*` → 303/401). La diferencia entre el código viejo y el nuevo en la pantalla de entrada es **una sola línea** (`_v = "15.8.1"` → `"15.9.1"`), y como las dos versiones leen `version.txt` de disco, la página se ve igual: por eso no sirve como marcador. **La confirmación visual la tendrás tú mañana**: al entrar, Admin → IA en tiempo real muestra la fila **NVIDIA** (con el código viejo esa fila no existe).

---

## 3. Alternativas técnicamente compatibles con este contenedor

Requisitos que he usado para comparar: (a) que no dependa de bajar por red un fichero grande en **cada arranque**, (b) que sea compatible con Python 3.13 + glibc + arquitectura x86_64, (c) que cambie lo menos posible, (d) que sea reversible sin perder nada.

| Opción | Cómo | ¿Descarga grande en el arranque? | Qué cambia | Veredicto |
|---|---|---|---|---|
| **A. Repetir A2 con la rueda vieja** | `imageio-ffmpeg==0.8.1` en `requirements.txt` | **Sí, 68 MB → vuelve a fallar** | nada | ❌ inservible |
| **B. Rueda local + `requirements.txt` que la instale desde fichero** | `skateds/bin/imageio_ffmpeg-0.7.0-…whl` + línea con ruta absoluta | **No** (solo certifi 160 KB y yt-dlp 2,5 MB) | 2 ficheros, **0 líneas de código** | ✅ **RECOMENDADA** |
| **C. Binario estático en `/skateds/bin/ffmpeg` + que el código lo busque** | opción B del estudio | No | 1 fichero de **79,8 MB** + cambio en `_ruta_ffmpeg()` + subida de versión | 🟡 válida pero sube el doble y toca código |
| **D. Fijar `imageio-ffmpeg==0.5.1`** (26,9 MB, bajo el corte) | una línea en `requirements.txt` | Sí, 26,9 MB cada arranque | 1 línea | 🟡 funciona pero sigue dependiendo de la red y da FFmpeg 4.2.2 |
| **E. binario de johnvansickle + extracción por código** | `tar.xz` de 41 MB | No | fichero + código de extracción | 🟡 más código, subida mayor que B |

**Por qué B gana:** no toca `servidor.py` (ni una línea, ni subida de versión), no depende de la red para el binario, da FFmpeg **7.0.2** (más nuevo que el de la 0.8.1), y revertir es borrar dos ficheros. La C queda como plan de escalada si algún día el panel dejara de instalar `requirements.txt`.

---

## 4. La solución recomendada (B), al detalle

### 4.1 Cambios necesarios (2 ficheros, ninguno existe-ya-en-producción salvo el requirements)

**1) `skateds/bin/imageio_ffmpeg-0.7.0-py3-none-manylinux2014_x86_64.whl` (NUEVO, 29.498.414 B)**
La rueda oficial de PyPI, íntegra (SHA-256 comprobado contra el índice de PyPI:
`4e1f36bef7bedd4bc5dc25f60a8345d88f57133fa1e754f09b411ac61b854408`).
Dentro va el binario `ffmpeg-linux-x86_64-v7.0.2` (79,8 MB, ELF x86-64, **estático**, para kernels ≥ 3.2.0).

**2) `/requirements.txt` (SUSTITUYE al que hay ahora en producción)**
Solo cambia la primera dependencia. En lugar de bajarla de PyPI, apunta al fichero local:

```
# (comentarios explicativos...)
/home/container/skateds/bin/imageio_ffmpeg-0.7.0-py3-none-manylinux2014_x86_64.whl
yt-dlp==2026.10.26
certifi==2026.10.23
```

Dos decisiones tomadas a propósito, ambas comprobadas con pip real:

- **Ruta ABSOLUTA** (`/home/container/…`): pip resuelve las rutas relativas de un `requirements.txt` respecto a su **directorio de trabajo**, que depende de cómo lance el panel el arranque. Comprobado: con `./bin/x.whl` y pip lanzado desde otro sitio → `Errno 2`. Con ruta absoluta → `Processing /home/container/…whl` sin descargar nada. La ruta es fija: la app corre en `/home/container/skateds` (lo dice su propio arranque).
- **Se queda en 0.7.0, no se sube a 0.8.1**: la 0.8.x es la que no cabe. La 0.7.0 trae FFmpeg 7.0.2, más nuevo que el 4.2.2 de sus hermanas pequeñas.

### 4.2 Qué NO cambia

`servidor.py`, `index.html`, `sw.js`, `version.txt`, los JS, los diccionarios, la clave NVIDIA, `datos/` entero, `app.py`, `manifest`, favicon, CSS, iconos y `motor/`. **La versión sigue siendo 15.9.1**: es la entrega corregida de la misma versión, no una nueva.

### 4.3 Cómo se instala en el siguiente arranque

OuiPanel ejecuta `pip install -r /requirements.txt`. Con el fichero nuevo verás en la Consola, **sin ninguna descarga grande**:

```
Processing /home/container/skateds/bin/imageio_ffmpeg-0.7.0-py3-none-manylinux2014_x86_64.whl
Installing collected packages: imageio-ffmpeg, certifi
Successfully installed certifi-2026.10.23 imageio-ffmpeg-0.7.0
```

y el arranque sigue con `MusicDetectStudio sirviendo /home/container/skateds`.

---

## 5. Pruebas (hechas y por hacer)

### 5.1 Hechas ya, en local

| Prueba | Resultado |
|---|---|
| Tamaños reales de las ruedas por versión (índice de PyPI) | 26,9 / 29,5 / **68,0** MB → confirma que el corte de 52,2 MB solo alcanza a la 0.8.x |
| Integridad de la rueda | SHA-256 **idéntico** al publicado por PyPI |
| Naturaleza del binario | ELF 64-bit, x86-64, **estáticamente enlazado**, x86-64, kernels ≥ 3.2.0 |
| Compatibilidad de la etiqueta | `manylinux2014_x86_64`; el contenedor ya aceptó `manylinux_2_28_x86_64` (instaló la 0.8.1) → es glibc moderno |
| pip con `requirements.txt` **exacto** (ensayo con plataforma Linux emulada) | instala imageio-ffmpeg **desde el fichero local**, sin descargarlo |
| Resolución de rutas en `requirements.txt` | relativa → depende del CWD (falla); **absoluta → funciona** |
| `get_ffmpeg_exe()` de la 0.7.0 | lee el binario **del propio paquete** vía `importlib.resources`: ni escribe en `$HOME` ni desempaqueta nada en caliente |
| yt-dlp sin pip | `motor/` (12 MB) ya está en el paquete y va primero en `sys.path` |
| `_ruta_ffmpeg()` con imageio disponible | en este Mac devuelve el binario real y ejecuta `ffmpeg -version` (7.1): el camino de código que usará producción ya está probado |
| Sintaxis de los scripts de despliegue | `sh -n` OK en los cuatro |

### 5.2 Por hacer, en el siguiente arranque (las haré yo)

1. **Consola de OuiPanel**: `Processing /home/container/…whl` + `Successfully installed imageio-ffmpeg-0.7.0` → el binario queda instalado.
2. `python3 herramientas/backend_prueba.py` (20/20) y `herramientas/produccion_prueba.py` → versión 15.9.1 y recursos (los dos fallos preexistentes de CSS/SW seguirán saliendo: son del muro de login, no de esto).
3. Revisar que la app responde y que la fila NVIDIA ya aparece en cuanto entres con tu cuenta.

### 5.3 Las que solo puedes hacer tú (necesitan cuenta admin)

- **Admin → IA en tiempo real**: fila **NVIDIA** verde y «Comprobar credencial» → *clave válida (84 modelos)*.
- **FFmpeg, la prueba de aceptación de verdad**: importar un vídeo de YouTube con imagen y sonido en **pistas separadas**. Debe bajar sin el aviso «haría falta FFmpeg» y el MP4 debe tener las dos pistas (el servidor lo comprueba con `ffmpeg -i` antes de entregarlo).
- Regresión de audio: bajar el mismo enlace como audio → sigue saliendo `.m4a`, igual que siempre.

---

## 6. Reversión

Dos ficheros, dos gestos, **sin tocar `datos/` ni la clave NVIDIA**:

```bash
cd /Users/albertruiz/MusicDetectStudio/prod-v15-9-1
./revertir-skateds.sh    # ya incluye estos dos pasos, además de los de la v15.9.1
```

- Borra `skateds/bin/imageio_ffmpeg-0.7.0-…whl` (y la carpeta `bin/` si queda vacía).
- Vuelve a dejar `/requirements.txt` como el de ahora mismo (copia exacta guardada en `prod-v15-9-1/requirements-pypi.txt`), que es la versión que falla en la descarga pero no rompe nada: la app arranca igual y el importador pide flujos combinados, como hasta hoy.

Reinicio posterior en OuiPanel y producción queda como está ahora mismo.

---

## 7. Riesgos asumidos y sus respuestas

| Riesgo | Valoración | Respuesta |
|---|---|---|
| La subida SFTP de 29,5 MB se corte (el límite medido era de la descarga del contenedor, que es otro canal) | bajo: es menos de la mitad del umbral y el script reintenta 8 veces | si fallara, plan C (binario directo) o D (fijar 0.5.1) |
| El panel lanzara pip desde un CWD raro | neutralizado: **ruta absoluta** | — |
| Espacio en disco del contenedor (80 MB desempaquetados + 30 MB de rueda) | bajo; el contenedor tiene gigas | si escaseara, plan C con `IMAGEIO_FFMPEG_EXE` |
| pip rechace la etiqueta `manylinux2014` | descartado: ya aceptó `manylinux_2_28` | plan C/D |
| Algún día el panel deje de instalar `requirements.txt` | no depende de nosotros | plan C documentado en `ESTUDIO-FFMPEG-OUIHEBER-SKATEDS.md` |

---

## 8. Resumen para el siguiente paso

1. Doy el visto bueno → subo **2 ficheros** (rueda + `requirements.txt`) por SFTP y los verifico por MD5 (unos 2 minutos).
2. **Reinicias** en OuiPanel (segundo reinicio; el primero no hacía falta repetirlo).
3. Compruebo yo la consola y las baterías; tú la fila NVIDIA y la descarga con pistas separadas.
4. Si algo no cuadra: `revertir-skateds.sh` y reinicio, y producción queda como ahora.
