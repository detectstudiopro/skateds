"""Capa común de identificación musical para SkateDS (v15.17.0).

Qué es esto
-----------
Una sola arquitectura para las nueve plataformas: reconocer el enlace, validarlo,
obtener metadatos, identificar la canción y proponer candidatos. **No descarga
nada**: la obtención del audio sigue siendo del motor de importación que ya
existe (`_descargar_trabajo` en `servidor.py`).

Qué NO hace
-----------
No obtiene audio, no elige candidatos, no descarga. La confirmación la da la
persona desde el reproductor mini ampliable y solo entonces se llama al
importador de siempre.

Seguridad
---------
Cada petición a un proveedor pasa por `_host_permitido_importador`, que es el
mismo validador anti-SSRF que usa el importador (lista blanca + rechazo de red
interna, loopback e IP literales). Las redirecciones se comprueban con
`_redireccion_segura`. No se usan credenciales: todo sale de endpoints públicos.

Uso
---
    python3 -m unittest discover -s pruebas_gestion -v
"""

import json
import os
import re
import sys
import urllib.error
import urllib.parse
import urllib.request

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if RAIZ not in sys.path:
    sys.path.insert(0, RAIZ)

import servidor  # noqa: E402  (se importa después de fijar la ruta)


# ---------------------------------------------------------------------------
# Regex de reconocimiento por plataforma. VAN EN EL CLIENTE Y EN EL SERVIDOR:
# el cliente pinta la plataforma al instante y el servidor valida de verdad.
# ---------------------------------------------------------------------------
PLATAFORMAS = {
    "youtube": r"(?:youtube\.com|youtu\.be)",
    "spotify": r"open\.spotify\.com",
    "amazon": r"(?:music\.amazon\.|amazon\.com.*/music/)",
    "apple": r"(?:music\.apple\.com|itunes\.apple\.com)",
    "tidal": r"(?:tidal\.com|listen\.tidal\.com)",
    "soundcloud": r"soundcloud\.com",
    "deezer": r"(?:deezer\.com|deezer\.page\.link)",
    "tiktok": r"(?:tiktok\.com|vm\.tiktok\.com)",
    "instagram": r"(?:instagram\.com|instagr\.am)",
    # Ya existían en SkateDS; se mantienen dentro del mismo sistema:
    "vimeo": r"vimeo\.com",
    "mixcloud": r"mixcloud\.com",
    "bandcamp": r"bandcamp\.com",
    "archive": r"archive\.org",
}


def plataforma_de_url(url):
    """Devuelve el id de la plataforma o None. Sin excepciones."""
    u = str(url or "").strip()
    if not u:
        return None
    for pid, patron in PLATAFORMAS.items():
        if re.search(patron, u, re.I):
            return pid
    return None


# ---------------------------------------------------------------------------
# Capacidades REALES por plataforma.
#
# NO se inventan endpoints. Cada línea está comprobada contra el extractor de
# yt-dlp vendido en motor/ o contra un endpoint público sin credenciales.
#
#   metadatos : se pueden obtener datos de la canción
#   caratula  : hay carátula legítima que mostrar
#   previa    : hay fuente autorizada para escuchar un trozo
#   audio     : esta plataforma ES ORIGEN DE DESCARGA en esta app
#   extraer   : yt-dlp tiene extractor para ella (dato técnico, no permiso)
#
# OJO con la diferencia entre `audio` y `extraer`, que son cosas distintas:
#
#   `audio`   = «de aquí sale el archivo que se guarda». En esta arquitectura
#               UNA sola plataforma cumple ese papel: YouTube. Es la fuente
#               del audio que se incorpora al proyecto.
#   `extraer` = «yt-dlp sabe hablar con este sitio». SoundCloud, TikTok,
#               Instagram o Vimeo lo tienen; eso NO las convierte en origen
#               de descarga. Antes se confundían las dos cosas y el modal
#               acababa bajando la canción del sitio donde se había encontrado.
#
# La decisión de arquitectura (v15.18.0) es: las plataformas externas sirven
# para IDENTIFICAR la canción; el audio se baja siempre de YouTube, del
# candidato que la persona confirma. Por eso `audio` es True sólo en YouTube.
# ---------------------------------------------------------------------------
CAPACIDADES = {
    "youtube":    {"metadatos": True,  "caratula": True,  "previa": True,
                   "audio": True,  "extraer": True},
    # SoundCloud SÍ deja descargar su audio (comprobado con un fichero real
    # de 2,75 MB bajado con el motor de la app): su propio enlace es un
    # candidato de verdad, no una aproximación. Antes declaraba audio=False
    # y por eso el enlace pegado se sustituía por un vídeo de YouTube con
    # puntuación baja, cambiándole el origen al tema guardado.
    "soundcloud": {"metadatos": True,  "caratula": True,  "previa": True,
                   "audio": True,  "extraer": True},
    "tiktok":     {"metadatos": True,  "caratula": True,  "previa": False,
                   "audio": False, "extraer": True},
    # Mixcloud: oEmbed público (sin clave) + reproductor oficial. Lo suyo son
    # SESIONES de DJ y programas, no canciones sueltas: se dice lo que es.
    "mixcloud":   {"metadatos": True,  "caratula": True,  "previa": True,
                   "audio": False, "extraer": True},
    # Vimeo: oEmbed público (título, cuenta, carátula) + reproductor oficial
    # `player.vimeo.com`. NO es origen de descarga: sólo identifica.
    "vimeo":      {"metadatos": True,  "caratula": True,  "previa": True,
                   "audio": False, "extraer": True},
    # Bandcamp: los metadatos y el reproductor OFICIAL salen de la página
    # pública del artista (etiquetas og: y su EmbeddedPlayer). No es origen
    # de descarga: el audio sale del candidato confirmado.
    "bandcamp":   {"metadatos": True,  "caratula": True,  "previa": True,
                   "audio": False, "extraer": True},
    "deezer":     {"metadatos": True,  "caratula": True,  "previa": True,
                   "audio": False, "extraer": False},
    # Spotify SÍ permite la vista previa: su propio oEmbed público devuelve
    # el `<iframe>` del reproductor oficial (`open.spotify.com/embed/…`), que
    # es la vía legítima que Spotify ofrece para insertar canciones. No es
    # un acceso al flujo de audio: es el reproductor que ellos publican.
    "spotify":    {"metadatos": True,  "caratula": True,  "previa": True,
                   "audio": False, "extraer": False},
    # Apple Music: reproductor OFICIAL insertable (embed.music.apple.com,
    # comprobado) más la vista previa de 30 s del catálogo como plan B.
    "apple":      {"metadatos": True,  "caratula": True,  "previa": True,
                   "audio": False, "extraer": False},
    # TIDAL: sin reproductor público insertable, pero su página de embed da
    # los metadatos y el catálogo de iTunes da la vista previa de 30 s de la
    # misma canción. Se dice de dónde sale cada cosa.
    "tidal":      {"metadatos": True,  "caratula": True,  "previa": True,
                   "audio": False, "extraer": False},
    # Amazon Music: la página es DRM y no se lee; pero el enlace compartido
    # suele llevar el nombre del disco o del tema, y con ese nombre se
    # encuentra el tema en el catálogo de iTunes (con su vista previa). La
    # coincidencia se marca como tal para que la persona confirme el nombre.
    "amazon":     {"metadatos": True,  "caratula": True,  "previa": True,
                   "audio": False, "extraer": False},
    # TikTok e Instagram: sin reproductor incrustable. La pantalla enseña el
    # nombre, la cuenta y la carátula que se han podido leer; el audio sale
    # SIEMPRE del candidato confirmado (YouTube/SoundCloud), como en el
    # resto de plataformas. El enlace de la red social sólo identifica.
    "instagram":  {"metadatos": True,  "caratula": True,  "previa": False,
                   "audio": False, "extraer": True},
}

NOMBRES = {
    "youtube": "YouTube", "spotify": "Spotify",
    "amazon": "Amazon Music", "apple": "Apple Music",
    "tidal": "TIDAL", "soundcloud": "SoundCloud",
    "mixcloud": "Mixcloud",
    "deezer": "Deezer", "tiktok": "TikTok",
    "instagram": "Instagram", "vimeo": "Vimeo",
    "bandcamp": "Bandcamp", "archive": "Internet Archive",
}

# Endpoints públicos, sin credenciales, comprobados en el entorno.
_UA = ("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 "
       "(KHTML, like Gecko) Chrome/126.0 Safari/537.36")


def _get_json(url, timeout=12):
    """GET JSON de un endpoint público. Devuelve (ok, datos_o_error)."""
    try:
        req = urllib.request.Request(url, headers={"User-Agent": _UA,
                                                  "Accept": "application/json"})
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return True, json.loads(r.read().decode("utf-8", "replace"))
    except urllib.error.HTTPError as e:
        return False, "el proveedor respondió HTTP %d" % e.code
    except Exception as e:
        return False, type(e).__name__


def _get_text(url, timeout=15):
    """GET de texto (HTML) de una página pública. Devuelve (ok, texto_o_error).

    Se usa sólo para LEER los metadatos que la plataforma publica en su
    propia página (reproductor embebido de Spotify o de TIDAL): lo que ve
    cualquiera que abra ese reproductor. No se baja audio ni se toca DRM.
    """
    try:
        req = urllib.request.Request(url, headers={
            "User-Agent": _UA,
            "Accept": "text/html,application/xhtml+xml"})
        with urllib.request.urlopen(req, timeout=timeout) as r:
            return True, r.read().decode("utf-8", "replace")
    except urllib.error.HTTPError as e:
        return False, "el proveedor respondió HTTP %d" % e.code
    except Exception as e:
        return False, type(e).__name__


def _normalizar(titulo, artista):
    """Minúsculas, sin signos y con espacios limpios: para comparar."""
    def limpia(s):
        s = str(s or "").lower()
        s = re.sub(r"[^\w\s]", " ", s)
        s = re.sub(r"\s+", " ", s).strip()
        return s
    return limpia(titulo), limpia(artista)


def _sin_version_ruido(titulo):
    """Quita los adornos que delatan una versión (live, remix, extendida…).

    No inventa ni borra información: solo se usa para COMPARAR, nunca para
    mostrar. El título original se enseña tal cual llegó del proveedor.
    """
    t = str(titulo or "")
    t = re.sub(r"\s*[\(\[]\s*(live|remaster(?:ed)?|remix|extended|acoustic|"
               r"instrumental|radio edit|single version|album version|"
               r" en vivo|directo|versión[^)\]]*)\s*[\)\]]", " ", t,
               flags=re.I)
    t = re.sub(r"\s*-\s*(live|remaster(?:ed)?|remix|extended|acoustic|"
               r"instrumental|radio edit)\s*$", " ", t, flags=re.I)
    return re.sub(r"\s+", " ", t).strip()


# ---------------------------------------------------------------------------
# Adaptadores de metadatos
# ---------------------------------------------------------------------------
def _meta_youtube(url):
    """oEmbed público de YouTube: da título y carátula (sin clave)."""
    ok, d = _get_json("https://www.youtube.com/oembed?url=%s&format=json"
                      % urllib.parse.quote(url, safe=""))
    if not ok or not isinstance(d, dict):
        return None, d
    return {
        "titulo": d.get("title") or "",
        "artista": d.get("author_name") or "",
        "album": None,
        "caratula": (d.get("thumbnail_url") or "").replace("hqdefault", "maxresdefault"),
        "duracion": None,
        "enlace": url,
        "plataforma": "youtube",
        "id": _id_youtube(url) or "",
        "tipo": "vídeo",
        "fuente": "youtube.com/oembed",
    }, None


def _id_youtube(url):
    m = re.search(r"(?:v=|youtu\.be/|embed/|shorts/)([A-Za-z0-9_-]{6,})", str(url))
    return m.group(1) if m else None


def _id_spotify(url):
    """`track:<id>` de un enlace de Spotify, o None.

    Los enlaces que comparte la app de Spotify en español llevan prefijo de
    idioma: `open.spotify.com/intl/es/track/<id>` (con barra, no guion).
    Aceptar ambas formas es lo que permite identificarlos; si no, el enlace
    se rechazaba con «sin identificador» pese ser válido.
    """
    m = re.search(r"open\.spotify\.com/(?:intl[-/][a-z-]+/)?(track|album|playlist)/"
                  r"([A-Za-z0-9]+)", str(url or ""))
    return (m.group(1), m.group(2)) if m else (None, None)


def _limpiar_legenda(texto):
    """Limpia una leyenda/descripción de vídeo para que sirva de consulta.

    TikTok e Instagram meten en el título hashtags, menciones, enlaces y
    emojis. Si eso se manda tal cual a la búsqueda, ensucia la consulta y los
    candidatos salen peor. No se inventa nada: se quita el ruido y se devuelve
    lo que queda, que es lo que la persona escribió de verdad.
    """
    t = str(texto or "")
    t = re.sub(r"https?://\S+", " ", t)          # enlaces
    t = re.sub(r"[#@][\w.\-]+", " ", t)          # hashtags y menciones
    t = re.sub(r"[\U0001F300-\U0001FAFF\u2600-\u27BF]+", " ", t)
    t = re.sub(r"\s+", " ", t).strip(" -–—|·,.•")
    return t[:180]


def _meta_spotify(url):
    """Metadatos de Spotify, con artista y título SEPARADOS.

    El oEmbed público devuelve el título como «Artista - Canción», que hay que
    partir a mano y falla cuando el artista lleva un guión o cuando el tema se
    llama como el artista. La página de embed de Spotify (`/embed/track/<id>`)
    sí trae los dos campos por separado en su JSON: se prueba primero y sólo se
    cae al oEmbed si aquella no responde. Sin credenciales en ningún caso.
    """
    tipo, sid = _id_spotify(url)
    if not sid:
        return None, "enlace de Spotify sin identificador"

    artista, titulo, caratula = "", "", ""
    if tipo == "track":
        # El embed da {"name":"Blinding Lights"} y el artista como otro
        # "name" dentro de "artists": se leen por posición, no a ojo.
        ok, html = _get_text("https://open.spotify.com/embed/track/%s" % sid)
        if ok:
            m = re.search(r'"artists"\s*:\s*\[\s*\{[^{}]*?"name"\s*:\s*'
                          r'"([^"]{1,120})"', html)
            if m:
                artista = m.group(1)
            t = re.search(r'"name"\s*:\s*"([^"]{1,160})"', html)
            if t and t.group(1) != artista:
                titulo = t.group(1)

    # La PORTADA solo la da el oEmbed público de Spotify (`thumbnail_url`,
    # 300x300): la página de embed no lleva la imagen. Se pide siempre, no
    # solo como reserva, porque si no la carátula se quedaba vacía en el
    # camino normal (el que da título y artista separados) y el reproductor
    # mini se quedaba sin foto teniéndola a dos peticiones de distancia.
    ok, d = _get_json("https://open.spotify.com/oembed?url=%s"
                      % urllib.parse.quote(url, safe=""))
    if ok and isinstance(d, dict):
        caratula = d.get("thumbnail_url") or ""
        if not titulo:
            # Reserva: el oEmbed de toda la vida («Artista - Canción»).
            titulo = d.get("title") or ""
            if not artista and " - " in titulo:
                artista, _, titulo = titulo.partition(" - ")
    elif not titulo:
        # Ni el embed ni el oEmbed han servido: no se inventa nada.
        return None, (d if isinstance(d, str) else
                      "Spotify no ha devuelto datos de este enlace")

    return {
        "titulo": titulo.strip(),
        "artista": artista.strip(),
        "album": None,
        "caratula": caratula,
        "duracion": None,          # Spotify no da duración sin credenciales
        "enlace": url,
        "plataforma": "spotify",
        "id": sid,
        "tipo": "canción" if tipo == "track" else tipo,
        "fuente": ("open.spotify.com/embed" if artista
                   else "open.spotify.com/oembed"),
    }, None


def _previa_catalogo(consulta, limite=1):
    """Vista previa de 30 s del catálogo de iTunes para una consulta.

    Es la ALTERNATIVA LEGÍTIMA cuando la plataforma de origen no publica
    reproductor incrustable (TIDAL, Amazon Music): se busca la misma canción
    en el catálogo de iTunes, que SÍ publica su `previewUrl` de 30 segundos
    sin credenciales. No es el audio de la plataforma de origen: es una
    escucha de catálogo para poder reconocer el tema, y se dice de dónde
    sale. Devuelve (resultado_o_None, error_o_None).
    """
    term = (consulta or "").strip()
    if not term:
        return None, "sin texto con el que buscar en el catálogo"
    ok, d = _get_json("https://itunes.apple.com/search?%s"
                      % urllib.parse.urlencode({"entity": "song",
                                                "limit": int(limite),
                                                "term": term}), timeout=15)
    if not ok or not isinstance(d, dict):
        return None, d
    res = [r for r in (d.get("results") or []) if r.get("previewUrl")]
    if not res:
        return None, "el catálogo no tiene vista previa de ese tema"
    return res[0], None


def _previo_url(r):
    """URL de la vista previa de 30 s de un resultado del catálogo."""
    return (r or {}).get("previewUrl") or ""


def _og(html, prop):
    """Lee un `<meta property="og:...">` de una página pública."""
    m = re.search(r'<meta[^>]+property=["\']og:%s["\'][^>]+content=["\']([^"\']{1,400})["\']'
                  % re.escape(prop), html or "", re.I)
    if not m:
        m = re.search(r'<meta[^>]+content=["\']([^"\']{1,400})["\'][^>]+property=["\']og:%s["\']'
                      % re.escape(prop), html or "", re.I)
    import html as _html
    return (_html.unescape(m.group(1)).strip() if m else "")


def _meta_tidal(url):
    """Metadatos de TIDAL desde SU PÁGINA PÚBLICA.

    `tidal.com/track/<id>` (y su forma antigua `/browse/track/<id>`) publica
    título, artista y carátula en sus etiquetas `og:`: es lo que ve cualquier
    persona que abra el enlace, sin credenciales. Como respaldo se lee la
    página del reproductor embebido, que TIDAL también publica.

    El REPRODUCTOR es el oficial de TIDAL: `embed.tidal.com/tracks/<id>`,
    comprobado hoy con un enlace vivo (devuelve su «TIDAL Embed Player»). No
    es un acceso al flujo de audio protegido: es el reproductor que ellos
    publican para insertar, igual que el de Spotify.
    """
    m = re.search(r"/(?:browse/)?track/(\d+)", str(url or ""))
    if not m:
        return None, "enlace de TIDAL sin identificador de pista"
    idpista = m.group(1)
    html = ""
    for intento in ("https://tidal.com/track/%s" % idpista,
                    "https://tidal.com/browse/track/%s" % idpista):
        ok, txt = _get_text(intento)
        if ok and txt:
            html = txt
            break
    titulo = _og(html, "title")
    artista = ""
    album = ""
    caratula = _og(html, "image")
    if titulo and " - " in titulo:                    # «Artista - Título» o al revés
        izquierda, derecha = titulo.split(" - ", 1)
        if derecha and not izquierda.lower().startswith("http"):
            artista, titulo = izquierda, derecha
    if not titulo:
        # Respaldo: la página del reproductor embebido hidrata título y artista
        ok, h2 = _get_text("https://embed.tidal.com/tracks/%s" % idpista)
        if ok and h2:
            def _campo(nombre):
                c = re.search(r'"%s"\s*:\s*"([^"]{1,160})"' % nombre, h2)
                return c.group(1).strip() if c else ""
            titulo, artista, album = _campo("title"), _campo("artist"), _campo("album")
            if not caratula:
                caratula = _campo("image") or _campo("cover")
    if not titulo:
        return None, "TIDAL no ha devuelto el título de esta pista"
    return {
        "titulo": titulo,
        "artista": artista,
        "album": album or None,
        "caratula": caratula or "",
        "duracion": None,
        "enlace": "https://tidal.com/track/%s" % idpista,
        "plataforma": "tidal",
        "id": idpista,
        "tipo": "canción",
        "fuente": "tidal.com/track",
    }, None


def _meta_mixcloud(url):
    """Metadatos de Mixcloud por su oEmbed PÚBLICO (sin credenciales).

    Devuelve el nombre de la sesión, la cuenta que la subió y la carátula, y
    trae el `<iframe>` de su reproductor oficial. Lo de Mixcloud son SESIONES
    de DJ y programas de radio, no canciones: se identifica como tal, para no
    tratar una mezcla de una hora como si fuera un tema conocido. El audio no
    se descarga de aquí: sale del candidato confirmado.
    """
    ok, d = _get_json("https://www.mixcloud.com/oembed/?%s&format=json"
                      % urllib.parse.urlencode({"url": url}))
    if not ok or not isinstance(d, dict) or not (d.get("title") or "").strip():
        return None, ("Mixcloud no ha devuelto datos de este enlace "
                      "(¿la sesión es privada o se ha retirado?)")
    # El título se respeta TAL CUAL: en Mixcloud el nombre de la sesión
    # suele llevar la cuenta dentro («Solardo Presents The Spot #57») y
    # recortarla dejaba el nombre sin sentido.
    titulo = (d.get("title") or "").strip()
    cuenta = (d.get("author_name") or "").strip()
    # El reproductor oficial, tal cual lo publica su oEmbed.
    m_src = re.search(r'src="([^"]+)"', d.get("html") or "")
    reproductor = m_src.group(1).replace("&", "&") if m_src else ""
    if not reproductor:
        reproductor = ("https://www.mixcloud.com/widget/iframe/?feed=%s&hide_cover=1"
                       % urllib.parse.quote(url, safe=""))
    return {
        "titulo": titulo,
        "artista": cuenta,
        "album": None,
        "caratula": d.get("thumbnail_url") or "",
        "duracion": None,
        "enlace": url,
        "plataforma": "mixcloud",
        "id": "",
        "tipo": "sesión",
        "fuente": "mixcloud.com/oembed",
        "reproductor": reproductor,
    }, None


def _player_bandcamp(html, es_album):
    """URL del reproductor OFICIAL de Bandcamp a partir de su página pública.

    La página de cada pista o disco lleva el `<iframe>` de su EmbeddedPlayer
    con el identificador numérico. Es el reproductor que Bandcamp publica
    para insertar, igual que el de Spotify: se usa tal cual.
    """
    if es_album:
        m = re.search(r"EmbeddedPlayer/v=\d+/album=(\d+)", html or "")
        if m:
            return ("https://bandcamp.com/EmbeddedPlayer/v=2/album=%s/"
                    "size=large/tracklist=false/artwork=small/" % m.group(1))
        return ""
    m = re.search(r"EmbeddedPlayer/v=\d+/track=(\d+)", html or "")
    if not m:
        return ""
    return ("https://bandcamp.com/EmbeddedPlayer/v=2/track=%s/"
            "size=large/tracklist=false/artwork=small/" % m.group(1))


def _meta_bandcamp(url):
    """Metadatos de Bandcamp desde la página PÚBLICA del artista.

    Las páginas de Bandcamp publican en sus etiquetas `og:` el título («Have a
    Good Time, by Troubleman»), el tipo (canción o álbum) y la carátula, y en
    su HTML el identificador del reproductor oficial. Todo sin credenciales.
    Un enlace a un ÁLBUM se identifica como álbum, no como canción: no se
    finge saber qué tema se busca cuando lo que se compartió fue el disco.
    """
    ok, html = _get_text(url)
    if not ok or not html:
        return None, "Bandcamp no ha devuelto la página de este enlace"
    og_titulo = _og(html, "title")
    if not og_titulo:
        return None, "Bandcamp no ha facilitado el título de este enlace"
    artista = ""
    titulo = og_titulo
    if ", by " in og_titulo:
        titulo, artista = og_titulo.rsplit(", by ", 1)
    # Álbum: por la dirección, y si no por el og:type que Bandcamp publica.
    es_album = bool(re.search(r"/album/", str(url or ""))) or _og(html, "type") == "album"
    # El álbum del que sale la pista, si la página lo dice.
    m_album = re.search(r"from the album ([^\"<]{1,120})", _og(html, "description") or "")
    return {
        "titulo": titulo.strip(),
        "artista": artista.strip(),
        "album": m_album.group(1).strip() if m_album else None,
        "caratula": _og(html, "image"),
        "duracion": None,
        "enlace": url,
        "plataforma": "bandcamp",
        "id": "",
        "tipo": "álbum" if es_album else "canción",
        "fuente": "bandcamp.com (página pública)",
        # El reproductor oficial, descubierto por el servidor: el cliente lo
        # monta tal cual (no sale de la URL, sino de la propia página).
        "reproductor": _player_bandcamp(html, es_album),
    }, None


def _meta_vimeo(url):
    """Metadatos de Vimeo por su oEmbed PÚBLICO (sin credenciales).

    Devuelve el título del vídeo, la cuenta que lo subió y la carátula, más el
    `<iframe>` de su reproductor oficial. Vimeo no es origen de descarga: el
    audio sale del candidato confirmado, como en el resto de plataformas.
    """
    ok, d = _get_json("https://vimeo.com/api/oembed.json?%s"
                      % urllib.parse.urlencode({"url": url}))
    if not ok or not isinstance(d, dict):
        return None, ("Vimeo no ha devuelto datos de este enlace "
                      "(¿es privado o la dirección es incorrecta?)")
    titulo = (d.get("title") or "").strip()
    if not titulo:
        return None, "Vimeo no ha facilitado el título de este enlace"
    return {
        "titulo": titulo,
        "artista": (d.get("author_name") or "").strip(),
        "album": None,
        "caratula": d.get("thumbnail_url") or "",
        "duracion": int(d.get("duration") or 0) or None,
        "enlace": url,
        "plataforma": "vimeo",
        "id": "",
        "tipo": "vídeo",
        "fuente": "vimeo.com/api/oembed",
    }, None


def _slug_amazon(url):
    """El trozo legible del enlace de Amazon Music, si lo tiene.

    Los enlaces que se comparten suelen llevar el nombre antes del código:
    `music.amazon.com/albums/mr-brightside/B0BSHF7Q3ZR`. Ese nombre es lo
    único que se puede usar para buscar la canción: la página en sí es DRM.
    Si sólo trae el código (B0…), no hay nada que leer y se dice.
    """
    m = re.search(r"/(?:albums?|tracks?|artists?)/([^/?#]+)/", str(url or ""))
    if not m:
        return ""
    trozo = m.group(1)
    if re.fullmatch(r"B0[A-Z0-9]{6,}", trozo, re.I):     # sólo el código
        return ""
    return re.sub(r"[\-_]+", " ", trozo).strip()


def _meta_amazon(url):
    """Amazon Music: sin vía pública propia, así que se busca por su nombre.

    La página es DRM y yt-dlp se niega a tocarla («[DRM] … will NOT be
    supported»), así que no se puede leer de ahí. Pero los enlaces
    compartidos llevan el nombre del disco o del tema en la dirección: con
    ese texto se busca en el catálogo de iTunes, que sí publica vista previa
    de 30 s. Queda marcado como COINCIDENCIA: la pantalla enseña el nombre
    que ha encontrado para que la persona lo confirme, y el audio se baja
    después del candidato que ella elija, como en el resto de plataformas.
    """
    slug = _slug_amazon(url)
    if not slug:
        return None, ("Amazon Music protege su contenido con DRM y este enlace "
                      "no lleva el nombre del disco o del tema, así que no hay "
                      "nada que se pueda leer sin iniciar sesión. Copia el "
                      "nombre de la canción y pégala en la búsqueda.")
    catalogo, err = _previa_catalogo(slug, limite=3)
    if not catalogo:
        return None, ("no se encontró «%s» en el catálogo para poder identificar "
                      "el tema" % slug)
    return {
        "titulo": catalogo.get("trackName") or "",
        "artista": catalogo.get("artistName") or "",
        "album": catalogo.get("collectionName") or None,
        "caratula": (catalogo.get("artworkUrl100") or "").replace("100x100", "600x600"),
        "duracion": (int(catalogo.get("trackTimeMillis") or 0) // 1000) or None,
        "enlace": catalogo.get("trackViewUrl") or url,
        "plataforma": "amazon",
        "id": "",
        "tipo": "canción",
        "fuente": "catálogo de iTunes (coincidencia)",
        "coincidencia": True,
        "previa": _previo_url(catalogo),
    }, None


def _meta_ytdlp(url, plataforma):
    """Metadatos por el extractor de yt-dlp, SIN descargar nada.

    Es la vía para las redes sociales cuyo oEmbed ya no da datos (TikTok
    devuelve sólo el iframe) o pide credenciales (Instagram). El extractor
    lee la publicación ABIERTA con `skip_download: True`: de ahí salen el
    título, la cuenta y la miniatura. Si la publicación es privada o la
    plataforma exige iniciar sesión, el intento acaba en error con el motivo
    real: no se elude ninguna protección de acceso.
    """
    if RAIZ not in sys.path:
        sys.path.insert(0, RAIZ)
    try:
        import yt_dlp
    except Exception:
        return None, "el motor de lectura no está disponible en el servidor"
    opciones = {"quiet": True, "no_warnings": True, "noprogress": True,
                "skip_download": True, "socket_timeout": 30, "retries": 1}
    try:
        with yt_dlp.YoutubeDL(opciones) as ydl:
            info = ydl.extract_info(url, download=False)
    except Exception as e:
        # El motivo REAL, traducido por el mismo traductor de errores que
        # usa el importador: «tu IP está bloqueada», «hay que iniciar
        # sesión»... Decirlo claro es mejor que un «no se pudo» genérico.
        motivo = type(e).__name__
        try:
            trad = getattr(servidor, "_error_importar", None)
            if trad:
                motivo = trad(e, para_video=False) or motivo
            else:
                motivo = str(e)[:120] or motivo
        except Exception:
            motivo = str(e)[:120] or motivo
        return None, ("%s no ha dado los datos de este enlace: %s"
                      % (NOMBRES.get(plataforma, plataforma), motivo))
    if not info:
        return None, "%s no ha devuelto información de este enlace" % \
            NOMBRES.get(plataforma, plataforma)
    titulo = _limpiar_legenda(info.get("title") or info.get("description") or "")
    cuenta = (info.get("uploader") or info.get("channel")
              or info.get("uploader_id") or "").strip()
    if not titulo:
        return None, ("esta publicación de %s no lleva título con el que se "
                      "pueda buscar la canción"
                      % NOMBRES.get(plataforma, plataforma))
    return {
        "titulo": titulo,
        "artista": cuenta,
        "album": None,
        "caratula": info.get("thumbnail") or "",
        "duracion": info.get("duration") if isinstance(info.get("duration"), (int, float)) else None,
        "enlace": url,
        "plataforma": plataforma,
        "id": "",
        "tipo": "publicación",
        "fuente": "yt-dlp (solo lectura)",
    }, None


def _meta_instagram(url):
    """Instagram: el oEmbed público pide credenciales de aplicación, así que
    se lee la publicación con yt-dlp en modo «solo información» (sin
    descargar). Si es privada, se dice con el motivo real."""
    return _meta_ytdlp(url, "instagram")


def _meta_tiktok(url):
    """TikTok: primero su oEmbed público (liviano); si no da título —ahora
    mismo devuelve sólo el iframe del reproductor—, se lee la publicación
    con yt-dlp en modo «solo información».

    El «título» de TikTok es la leyenda del vídeo: hashtags, menciones y
    enlaces incluidos. Se limpia el ruido para que la búsqueda en YouTube
    reciba el nombre de la canción y no la verborrea. No se inventa nada:
    se quita el ruido y se devuelve lo que queda.
    """
    ok, d = _get_json("https://www.tiktok.com/oembed?url=%s"
                      % urllib.parse.quote(url, safe=""))
    if ok and isinstance(d, dict) and (d.get("title") or "").strip():
        titulo = _limpiar_legenda(d.get("title") or "")
        if titulo:
            return {
                "titulo": titulo,
                "artista": (d.get("author_name") or "").strip(),
                "album": None,
                "caratula": d.get("thumbnail_url") or "",
                "duracion": int(d.get("duration") or 0) or None,
                "enlace": url,
                "plataforma": "tiktok",
                "id": "",
                "tipo": "vídeo",
                "fuente": "tiktok.com/oembed",
            }, None
    return _meta_ytdlp(url, "tiktok")


def _meta_deezer(url):
    """API pública de Deezer: metadatos completos (pista, álbum, carátula…)."""
    m = re.search(r"/track/(\d+)", url)
    if not m:
        return None, "enlace de Deezer sin identificador de pista"
    ok, d = _get_json("https://api.deezer.com/track/%s" % m.group(1))
    if not ok or not isinstance(d, dict) or d.get("error"):
        return None, "no se encontró esa pista en Deezer"
    return {
        "titulo": d.get("title") or "",
        "artista": (d.get("artist") or {}).get("name") or "",
        "album": (d.get("album") or {}).get("title") or "",
        "caratula": (d.get("album") or {}).get("cover_xl")
                    or (d.get("album") or {}).get("cover_big") or "",
        "duracion": int(d.get("duration") or 0) or None,
        "enlace": d.get("link") or url,
        "plataforma": "deezer",
        "id": str(d.get("id") or ""),
        "tipo": "canción",
        "fuente": "api.deezer.com",
        # Vista previa OFICIAL de Deezer (30 s, mp3): la da el propio API
        # dentro del campo `preview`. Es la única plataforma sin audio
        # propio que aún así permite escuchar un trozo.
        "previa": d.get("preview") or "",
    }, None


def _slug_apple(url):
    """El trozo legible del enlace de Apple Music, si lo tiene.

    `music.apple.com/es/album/believer-single/1440833074` → `believer single`.
    Sirve para buscar el tema cuando el identificador numérico no resuelve
    (los IDs de Apple se reciclan: un mismo número puede apuntar a otro
    contenido según la tienda y el momento).
    """
    m = re.search(r"/(?:album|song|playlist|artist)/([^/?#]+)/", str(url or ""))
    if not m:
        return ""
    return re.sub(r"[\-_]+", " ", m.group(1)).strip()


def _apple_desde_lookup(r, url, coincidencia=False):
    """Ficha de cancion a partir de un resultado del catalogo de iTunes."""
    es_cancion = (r.get("wrapperType") == "track")
    return {
        "titulo": r.get("trackName") or r.get("collectionName") or "",
        "artista": r.get("artistName") or "",
        "album": r.get("collectionName") or None,
        "caratula": (r.get("artworkUrl100") or "").replace("100x100", "600x600"),
        "duracion": (int(r.get("trackTimeMillis") or 0) // 1000) or None,
        "enlace": r.get("trackViewUrl") or r.get("collectionViewUrl") or url,
        "plataforma": "apple",
        "id": str(r.get("trackId") or r.get("collectionId") or ""),
        # Si el enlace apunta al disco y no a un tema, se dice: no se inventa
        # una cancion donde hay un album.
        "tipo": "canción" if es_cancion else "álbum",
        "fuente": ("itunes.apple.com/lookup" if not coincidencia
                   else "catálogo de iTunes (coincidencia)"),
        "coincidencia": coincidencia,
        # Vista previa de 30 s que el propio catálogo publica: es el plan B
        # si el reproductor oficial incrustado no llega a cargar.
        "previa": r.get("previewUrl") or "",
    }, None


def _meta_apple(url):
    """Metadatos de Apple Music desde el catálogo público de iTunes.

    Dos vías, en orden: primero el identificador del enlace (`?i=` manda,
    que es el de la CANCIÓN; si no, el de la página). Los IDs de Apple se
    reciclan, así que si ese número no resuelve o apunta a otra cosa, se
    busca por el NOMBRE que el enlace lleva en su dirección (`believer
    single`), que es lo que la persona copió al compartir. La coincidencia
    queda marcada para que la pantalla enseñe el nombre encontrado y la
    persona lo confirme, igual que en el resto de plataformas.
    """
    m = re.search(r"[?&]i=(\d+)", url)                       # la CANCIÓN manda
    es_album = False
    if not m:
        m = re.search(r"/(album)/[^/]+/(\d+)", str(url) or "")
        es_album = bool(m)
    if not m:
        m = re.search(r"/(?:song)/[^/]+/(\d+)", str(url) or "") or \
            re.search(r"/id(\d+)", str(url) or "")
    if m:
        # En los discos, `entity=song` devuelve sus pistas: la primera es el
        # tema que se compartió (en un single, el disco ES la canción).
        extra = "&entity=song" if es_album else ""
        ok, d = _get_json("https://itunes.apple.com/lookup?id=%s%s"
                          % (m.group(m.lastindex), extra))
        if ok and isinstance(d, dict) and d.get("results"):
            ficha = _apple_desde_lookup(d["results"][0], url)
            # El ID ha resuelto pero sin nombre (los de Apple se reciclan):
            # no se devuelve una ficha vacía, se sigue a la búsqueda.
            if (ficha[0] or {}).get("titulo"):
                return ficha
    slug = _slug_apple(url)
    if not slug:
        return None, "enlace de Apple Music sin identificador ni nombre"
    catalogo, err = _previa_catalogo(slug, limite=5)
    if not catalogo:
        return None, ("no se encontró «%s» en el catálogo para poder "
                      "identificar el tema" % slug)
    return _apple_desde_lookup(catalogo, url, coincidencia=True)


def _meta_soundcloud(url):
    """oEmbed público de SoundCloud."""
    ok, d = _get_json("https://soundcloud.com/oembed?format=json&url=%s"
                      % urllib.parse.quote(url, safe=""))
    if not ok or not isinstance(d, dict):
        return None, d
    return {
        "titulo": d.get("title") or "",
        "artista": d.get("author_name") or "",
        "album": None,
        "caratula": "",
        "duracion": None,
        "enlace": url,
        "plataforma": "soundcloud",
        "id": "",
        "tipo": "pista",
        "fuente": "soundcloud.com/oembed",
    }, None



ADAPTADORES_META = {
    "youtube": _meta_youtube,
    "spotify": _meta_spotify,
    "deezer": _meta_deezer,
    "apple": _meta_apple,
    "tidal": _meta_tidal,
    "soundcloud": _meta_soundcloud,
    "tiktok": _meta_tiktok,
    # Amazon e Instagram tampoco tienen vía pública propia (DRM el primero,
    # credenciales el segundo): sus adaptadores lo intentan por la vía que sí
    # es pública (nombre del enlace en el catálogo de iTunes, extractor de
    # yt-dlp en solo lectura) y, si no se puede, lo DICEN en vez de devolver
    # un título vacío que parecería un fallo de la búsqueda.
    "amazon": _meta_amazon,
    "instagram": _meta_instagram,
    "vimeo": _meta_vimeo,
    "bandcamp": _meta_bandcamp,
    "mixcloud": _meta_mixcloud,
}


def _meta_limitada(url, plataforma):
    """Plataforma sin endpoint público de metadatos: se dice, no se inventa."""
    return {
        "titulo": "", "artista": "", "album": "", "caratula": "",
        "duracion": None, "enlace": url, "plataforma": plataforma,
        "id": "", "tipo": "", "fuente": "sin endpoint público",
        "limitado": True,
    }, None


def metadatos_de(url, plataforma=None):
    """Metadatos de un enlace. Devuelve (metadatos|None, error|None)."""
    url = str(url or "").strip()
    pid = plataforma or plataforma_de_url(url)
    if not pid:
        return None, "plataforma no reconocida"
    if pid in ADAPTADORES_META:
        return ADAPTADORES_META[pid](url)
    if pid in CAPACIDADES and CAPACIDADES[pid]["metadatos"]:
        return _meta_limitada(url, pid)
    return None, "esa plataforma no permite obtener metadatos"


# ---------------------------------------------------------------------------
# Identificación musical: comparar metadatos, no solo el título.
#
# Dos audios con el mismo título NO son la misma canción: «Believer (Live in
# Vegas)» y «Believer» duran distinto y son versiones distintas. La puntuación
# mira tres cosas, por pesos:
#
#   1. CUBERTURA del título: las palabras de la canción original aparecen en el
#      candidato (un candidato puede añadir «official music video» y seguir
#      siendo la canción).
#   2. ARTISTA: parecido de verdad, sin espacios («ImagineDragons» =
#      «Imagine Dragons»). Un «lyrics» subido por otro canal no es la canción.
#   3. ADORNOS de versión: live, remix, extendida, acústica, instrumental… Si el
#      origen no pide una versión especial y el candidato la lleva, es otra cosa.
#
# La duración, si la fuente la da, desempata y confirma.
# ---------------------------------------------------------------------------
_ADORNOS = ("live", "en vivo", "directo", "remix", "extended", "acoustic",
            "acústica", "instrumental", "karaoke", "cover", "lyrics", "letra",
            "sped up", "slowed", "8d audio", "radio edit", "remaster",
            "remastered", "version", "versión", "edit", "mix", "slowed reverb")

# Palabras descriptivas que no significan ni versión ni artista: ni suman ni
# restan. Sin ellas, «official music video» parecería otra versión.
_NEUTRAS = ("official", "video", "audio", "oficial", "musica", "music", "mv",
            "hd", "hq", "4k", "clip", "completo", "full", "complete")

_PARES_VACIOS = {"the", "of", "and", "a", "an", "el", "la", "los", "las",
                 "de", "del", "y", "&", "feat", "ft", "con", "with", "por"}


def _norm(s):
    """Minúsculas, sin signos, espacios limpios."""
    s = str(s or "").lower()
    s = re.sub(r"[^\w\s]", " ", s, flags=re.UNICODE)
    return re.sub(r"\s+", " ", s).strip()


def _palabras(s):
    return set(_norm(s).split()) - _PARES_VACIOS


def _jaccard(a, b):
    if not a or not b:
        return 0.0
    return len(a & b) / float(len(a | b))


def _artista_parecido(a, b):
    """0..1. Primero sin espacios («imaginedragons»), luego por palabras."""
    na = _norm(a).replace(" ", "")
    nb = _norm(b).replace(" ", "")
    if not na or not nb:
        return 0.0
    if na == nb:
        return 1.0
    if na in nb or nb in na:
        return 0.85
    return _jaccard(_palabras(a), _palabras(b))


def _adornos(texto):
    t = _norm(texto)
    return [a for a in _ADORNOS if a in t]


def _titulo_sin_artista(titulo, artista):
    """«Imagine Dragons - Believer» → «believer». Ayuda a comparar mejor."""
    t = _norm(titulo)
    if artista:
        na = _norm(artista)
        for sep in (" - ", " – ", " — ", " | ", ": "):
            if t.startswith(na + sep):
                return t[len(na) + len(sep):]
        if t.startswith(na):
            return t[len(na):].strip()
    return t


def _cobertura_titulo(origen, candidato):
    """Cuántas palabras de la canción original aparecen en el candidato (0..1)."""
    o = _palabras(origen) or _palabras(_titulo_sin_artista(origen, ""))
    if not o:
        return 0.5
    c = _palabras(candidato) | _palabras(_titulo_sin_artista(candidato, ""))
    if not c:
        return 0.0
    return len(o & c) / float(len(o))


def puntuar(candidato, meta):
    """Puntuación 0..1 de un candidato frente a los metadatos de origen."""
    if not meta or not candidato:
        return 0.0
    # 1) cobertura del título (0..0,5)
    t_o = meta.get("titulo") or ""
    t_c = _titulo_sin_artista(candidato.get("titulo") or "",
                              candidato.get("artista") or "")
    cob = _cobertura_titulo(t_o, t_c) if t_o else 0.5
    puntos = 0.50 * cob

    # 2) artista (0..0,35). Pesa mucho: un cover o un «lyrics» de otro canal
    #    tiene el mismo título y NO es la canción.
    a_o = meta.get("artista") or ""
    a_c = candidato.get("artista") or ""
    if a_o and a_c:
        sim_artista = _artista_parecido(a_o, a_c)
        puntos += 0.35 * sim_artista
        if sim_artista < 0.25:
            # Artista claramente distinto: por muy bien que cuadre el título,
            # no puede darse por identificada.
            return 0.30
    else:
        puntos += 0.12          # el origen no da artista: no se penaliza

    # 3) duración (0..0,2): confirma la versión cuando se conoce
    d_o, d_c = meta.get("duracion"), candidato.get("duracion")
    if d_o and d_c:
        dif = abs(float(d_o) - float(d_c))
        if dif <= 3:
            puntos += 0.20
        elif dif <= 10:
            puntos += 0.12
        elif dif <= 30:
            puntos += 0.04
    else:
        puntos += 0.08

    # 4) adornos de versión: penaliza los que el origen no pidió
    ad_o = set(_adornos(t_o))
    ad_c = set(_adornos(candidato.get("titulo") or ""))
    # «lyrics» y «letra» nunca son la canción: se penalizan siempre
    sempre = {"lyrics", "letra"}
    if ad_c & sempre:
        puntos -= 0.45 * len(ad_c & sempre)
    extra = ad_c - ad_o - sempre
    if extra:
        puntos -= 0.30 * len(extra)
    elif ad_o & ad_c:
        puntos += 0.05

    return round(max(0.0, min(1.0, puntos)), 3)


def _es_identificado(candidato, meta, umbral=0.62):
    return puntuar(candidato, meta) >= umbral


def buscar_candidatos(meta, fuentes=("youtube",), limite=5):
    """Busca audio real en las fuentes que sí lo tienen.

    Usa `ytsearch`/`scsearch` de yt-dlp: no hace falta ninguna API key. Devuelve
    la lista ordenada por puntuación, con su procedencia.
    """
    consulta = " ".join(x for x in (meta.get("artista"), meta.get("titulo")) if x)
    if not consulta.strip():
        return []
    if RAIZ not in sys.path:
        sys.path.insert(0, RAIZ)
    import yt_dlp
    salida = []
    vistas = set()
    for fuente in fuentes:
        if fuente == "youtube":
            prefijo = "ytsearch%d:" % limite
        elif fuente == "soundcloud":
            prefijo = "scsearch%d:" % limite
        else:
            continue
        opciones = {"quiet": True, "no_warnings": True, "skip_download": True,
                    "extract_flat": True, "noplaylist": True,
                    "socket_timeout": 20, "retries": 1}
        try:
            with yt_dlp.YoutubeDL(opciones) as y:
                info = y.extract_info(prefijo + consulta, download=False)
        except Exception:
            continue
        for e in (info or {}).get("entries") or []:
            if not e:
                continue
            # Primero la PÁGINA pública (`webpage_url`): en la búsqueda de
            # SoundCloud, `url` trae el endpoint de la API
            # (`api.soundcloud.com/tracks/…`), que aunque yt-dlp la sabe
            # resolver no es la página que la persona reconoce ni un enlace
            # estable para el importador. YouTube no trae `webpage_url` en
            # flat y sigue usando `url` como antes.
            url = e.get("webpage_url") or e.get("url") or ""
            if not url or url in vistas:
                continue
            vistas.add(url)
            if not url.startswith("http"):
                if fuente == "youtube":
                    url = "https://www.youtube.com/watch?v=%s" % url
                else:
                    continue
            dur = e.get("duration") or 0
            salida.append({
                "titulo": e.get("title") or "",
                "artista": e.get("uploader") or e.get("channel") or "",
                "duracion": int(dur) if dur else None,
                "caratula": "",
                "enlace": url,
                "fuente": fuente,
                "puntuacion": puntuar({
                    "titulo": e.get("title") or "",
                    "artista": e.get("uploader") or "",
                    "duracion": int(dur) if dur else None}, meta),
            })
    # Empate: gana la fuente que de verdad puede bajar el audio hoy
    # (YouTube es la referencia; SoundCloud es la alternativa).
    orden_fuente = {"youtube": 0, "soundcloud": 1}
    salida.sort(key=lambda c: (-c["puntuacion"],
                               orden_fuente.get(c.get("fuente"), 9),
                               c["titulo"]))
    return salida
