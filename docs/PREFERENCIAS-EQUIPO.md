# Preferencias y límites del equipo (leer antes de proponer nada)

## El Mac del usuario — POCO RECURSO
- MacBook Air **x86_64**, macOS 14.8.9.
- **Homebrew no es fiable aquí**: avisa de «Tier 3 configuration» (macOS no soportado
  oficialmente) y `brew install rclone` **se quedó colgado**, hubo que forzar la
  salida de Terminal. **No volver a proponer `brew install`.**
- Al filledel disco (71 MB libres) cualquier instalación se rompía. Ya se liberaron
  ~12 GB, pero:
  - Preferir siempre **un único archivo** que se pueda borrar después.
  - Nada de herramientas pesadas, compilaciones niEntornos grandes en el Mac.
  - Si algo se instala, debe quedar **0 MB** al terminar.
- La Terminal se cuelga con facilidad: dar siempre comandos **cortos**,uno a uno,
  y que el usuario pueda cancelar con Ctrl+C.

## Dónde va cada cosa
| Qué | Dónde |
|---|---|
| Copias de seguridad | Nube (Google Drive vía rclone), NO en la Pi |
| Datos de la app | Ficheros pequeños en `usuarios.json`, `config.json`, etc. |
| Audio (WAV/MP3) | **Nunca en el servidor**: vive en el navegador del usuario (IndexedDB) |
| Downloads/Descargas de herramientas | Carpeta temporal; borrar al terminar |

## Autorización de Google (rclone)
Se hace **una vez**, y el Mac solo hace de notario:
1. Se baja **un solo archivo** de rclone (no Homebrew).
2. Se autoriza la cuenta de Google.
3. Se copia `rclone.conf` a la Pi.
4. **Se borra el archivo** del Mac.

En la Pi, rclone **ya viene instalado** dentro del add-on (`despliegue-pi/mds/Dockerfile`),
así que en la Raspberry no se instala nada a mano.

## Cosas que hay que recordar
- El idioma por defecto de la app se detecta del navegador; si sale en gallego o
  catalán cuando no se quiere, es porque el navegador está en ese idioma.
- El texto interno del selector de archivos («Elegir archivos») lo pone el sistema
  operativo en su idioma: **no se puede traducir desde la app**.