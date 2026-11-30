# SkateDS

[![CI](https://github.com/detectstudiopro/skateds/actions/workflows/ci.yml/badge.svg)](https://github.com/detectstudiopro/skateds/actions/workflows/ci.yml)
[![Licencia](https://img.shields.io/badge/licencia-MIT-green)](LICENSE)
[![Manual](https://img.shields.io/badge/manual-en%20línea-38bdf8)](https://detectstudiopro.github.io/skateds/)

Aplicación web **autoalojada** para la gestión y el análisis de patinaje:
vídeo, música e inteligencia artificial, con panel de administración, manual de
usuario y copias de seguridad cifradas.

Versión actual: **15.20.38**

- 📖 **[Manual de usuario en línea](https://detectstudiopro.github.io/skateds/)**
- 🧾 [Registro de cambios](CHANGELOG.md)
- 🔒 [Política de seguridad](SECURITY.md)

## Qué hace

- **Servidor web sin dependencias de framework**: `ThreadingHTTPServer` de la
  biblioteca estándar de Python, con API propia (JSON) y estáticos.
- **Panel de administración** (`flm_admin.py`, `flm_arranque.py`, `js/motores/roles.js`):
  gestión de usuarios y roles, configuración y diagnostico del sistema.
- **Motor de vídeo** con `yt-dlp` vendorizado en `motor/`: importar desde URL,
  separar y convertir pistas, medir audio (FFmpeg vía `imageio-ffmpeg`).
- **Proveedores de música con IA** (`nucleo_ia/`): varios proveedores
  configurables; documentación en `LEEME-IA.md`.
- **Copias de seguridad cifradas** (`backup.py`): copia local + fichero de
  secretos cifrado con OpenSSL, subida a Google Drive con rclone, verificación
  del archivo subido y rotación configurable. Los avisos por correo se envían
  **una vez por incidencia**, no una por intento.
- **Contenido**: manual de usuario (`manual/`), capturas, reglamentos,
  `content-sheets` e importador de propuestas.
- **Multiidioma**: castellano, catalán, euskera, gallego e inglés.

## Capturas

| Música | Editor musical | Análisis | Multipista |
|---|---|---|---|
| ![Pantalla de música](docs/capturas/pantalla_musica.png) | ![Editor musical](docs/capturas/pantalla_editor_musical.png) | ![Análisis](docs/capturas/pantalla_analisis.png) | ![Multipista](docs/capturas/pantalla_multipista.png) |

Las capturas completas están en [`capturas/`](capturas/).

## Nota sobre el yt-dlp vendorizado

`motor/` contiene una copia de **yt-dlp** con un cambio respecto al original: se ha
retirado el extractor de **Shahid** (`shahid.py`) porque llevaba incrustadas
credenciales de un servicio de terceros. Se han actualizado sus tres índices
(`_extractors.py`, `lazy_extractors.py`, `extractors.py`) y se ha comprobado que
los 1749 extractores restantes cargan correctamente. Una URL de ese servicio la
recoge ahora el extractor genérico, que falla con un mensaje claro.

## Estructura

```
servidor.py        Servidor, API y aplicación (punto de entrada)
flm_admin.py       Panel de administración
flm_arranque.py    Arranque y comprobaciones de salud
backup.py          Copias de seguridad cifradas a la nube
motor/             yt-dlp vendorizado (motor de descarga)
nucleo_ia/         Proveedores de música con IA
js/ css/ img/      Frontend
manual/            Manual de usuario
docs/ reglamentos/ content-sheets/ capturas/
scripts/           Utilidades (rotación de copias, etc.)
```

## Requisitos

- Python 3.10+
- Dependencias declaradas en `requirements.txt` (`yt-dlp`, `certifi`) y
  `imageio-ffmpeg` para el trabajo con audio/vídeo.
- `openssl` y `rclone` solo si se usan las copias de seguridad cifradas.

## Puesta en marcha

```bash
pip install -r requirements.txt
python3 servidor.py
```

Al primer arranque la aplicación crea su propia configuración y sus datos de
gestión; no se incluye ninguna credencial en el repositorio.

## Copias de seguridad

`backup.py` genera una copia local, cifra los secretos con OpenSSL, la sube con
`rclone`, **verifica** lo subido y rota las copias antiguas. La configuración
(activo/inactivo, destino, cadencia, retención, cifrado) se gestiona desde el
panel de administración.

## Licencia

MIT. Consulta [LICENSE](LICENSE).