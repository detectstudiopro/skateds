# Desplegar SkateDS en la VPS (Time4VPS, Debian 12)

La pieza crítica (FreeLLMAPI compartido, puerto 31415) **ya corre en la
VPS** — SkateDS NO lleva el suyo (`flm_arranque.asegurar()` detecta que no
hay nada que lanzar y consume el compartido).

## 1. Código

```bash
mkdir -p /srv/apps && chown albert:albert /srv/apps
sudo -u albert git clone https://github.com/detectstudiopro/skateds.git /srv/apps/skateds
cd /srv/apps/skateds && git log --oneline -1
```

Dependencias (`pip install -r requirements.txt`, en venv o global):
- `imageio-ffmpeg` → binario de FFmpeg (separa, convierte y mide audio)
- `yt-dlp` → va VENDORIZADO en `motor/yt_dlp` (12 MB), con prioridad
- `certifi` → certificados HTTPS salientes
- OPCIONAL: `rclone` (copias de seguridad), si se usa

## 2. Datos (lo que NO viene del repo)

SkateDS guarda poco y solo lo que la familia sube:

| Dónde | Qué |
|---|---|
| `datos/audio_nube/` | audios subidos a los proyectos (sha256, deduplicados) |
| `datos/*.json` | sesiones, registro, estado de descubrimiento |
| TEMPORAL | las importaciones de URL bajan a `/tmp` y SE BORRAN al acabar |

```bash
# En el servidor viejo (con la app parada), copiar datos/ entero:
rsync -av /ruta/skateds/datos/ root@80.209.230.124:/srv/apps/skateds/datos/
chown -R albert:albert /srv/apps/skateds/datos
```

## 3. Servicio y Nginx

Los ficheros están en el repo, `despliegue/vps/`:

```bash
cp /srv/apps/skateds/despliegue/vps/skateds.service /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now skateds
curl -s http://127.0.0.1:8206/ | head -3        # debe devolver el panel

cp /srv/apps/skateds/despliegue/vps/nginx-skateds.conf /etc/nginx/sites-available/skateds
ln -sf /etc/nginx/sites-available/skateds /etc/nginx/sites-enabled/
nginx -t && systemctl reload nginx
```

## 4. Config IA

`flm_arranque.asegurar()` detecta el router compartido; si hiciera falta
fijarlo a mano, apuntar a `http://127.0.0.1:31415` con el token de
`/srv/freellmapi-datos/freellmapi.token`.

## 5. DNS y HTTPS (solo cuando 1-4 funcionen)

```bash
curl "https://www.duckdns.org/update?domains=skateds&token=TOKEN&ip=80.209.230.124"
certbot --nginx -d skateds.duckdns.org
```

## 6. Verificación real (no vale el curl)

1. Entrar al panel con usuario.
2. **Importar una URL de YouTube** (verifica yt-dlp + ffmpeg en la VPS).
3. **Analizar un programa** (verifica el cómputo de audio).
4. Reproducir un audio de `audio_nube`.

## 7. Vuelta atrás

DuckDNS → IP de OuiHeberg (segundos). Nada se borra hasta una semana estable.

## 8. Despliegues a partir de entonces

```bash
cd /srv/apps/skateds && git pull && systemctl restart skateds
```
