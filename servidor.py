#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Servidor de SkateDS — estático + APIs + acceso + roles.

Uso:  python3 servidor.py [puerto]      (por defecto 8642)

ACCESO Y ROLES:
  POST /api/crear_acceso   {usuario, clave}   solo si aún no existe (admin)
  POST /api/login         {usuario, clave}   -> sesión de ADMINISTRADOR
  POST /api/free/solicitar {email}          -> pide/renueva verificación por correo
  POST /api/free/verificar {token}          -> verifica correo y devuelve token de acceso
  POST /api/entrar_free {access_token}      -> sesión FREE identificada (prueba 7 días)
  POST /api/entrar_pro    {clave}           -> sesión PRO (clave del admin)
  POST /api/salir                           -> cierra la sesión
  GET  /api/rol           {free_inicio?}     -> rol de esta sesión + prueba
  POST /api/cambiar_clave {clave_actual, clave_nueva} (admin)

  Roles: admin (el dueño), pro (clave de acceso), free (prueba con
  contador de días; al caducar pide clave Pro). El panel de administración
  solo existe en sesiones admin.

IA (con failover automático):
  POST /api/ia {proveedor, prompt, contexto}
    proveedor: "auto" (Groq→Vireonix) | "groq" | "vireonix"
  La clave de Groq vive SOLO aquí (ia_groq.key). Cada llamada se registra
  en uso_ia.jsonl (visible en el panel admin, con el porqué de cada error).

FUENTES OFICIALES (solo lectura, allowlist):
  POST /api/proxy          {url, metodo?, datos?}
  POST /api/proxy_lote     {items:[{id,url,metodo?,datos?}]}
  POST /api/sheet_instalar {archivo, fecha}   copia byte-idéntica + sha256
  POST /api/descargar      {url, titulo?}     -> reglamentos/nuevos/

  IMPORTADOR UNIVERSAL (identificacion; NO descarga):
    POST /api/identificar   {url, limite?}  -> plataforma, capacidades,
                                        metadatos y candidatos de audio.
    El audio se baja despues con /api/importar-url, SOLO si la persona
    confirma un candidato.

BIBLIOTECA (fuentes externas; catálogo, NUNCA audio):
  GET  /api/biblioteca/config   {ok, fuentes}   configuración guardada
  POST /api/biblioteca/config   {fuentes:[…]}   solo admin. Solo campos de
                                 configuración: id, url, nombre, activa,
                                 estado, última comprobación. Nunca audio,
                                 nunca credenciales.
  POST /api/biblioteca/leer     {id}   lee el CATÁLOGO de la fuente
                                 configurada y devuelve texto. El SERVIDOR
                                 decide la URL (no la elige quien la pide), solo
                                 acepta su propia allowlist, y si lo que
                                 contesta es audio lo rechaza en vez de
                                 reenviarlo. No guarda nada: cada consulta
                                 vuelve a preguntar a la fuente.

ADMIN (solo sesión admin):
  GET  /api/admin/uso      estadísticas de IA (por proveedor, fallos, últimas)
  GET  /api/admin/errores  llamadas fallidas con su motivo
  GET/POST/DELETE /api/admin/claves   gestión de claves Pro
  GET/POST /api/admin/config          configuración (IA por defecto, textos…)

Multiplataforma: Mac, Linux, Windows, Raspberry Pi — solo librería estándar.
"""

import datetime
import glob
import hashlib
import hmac
import http.cookies
import http.cookiejar
import json
import math
import os
import re
import secrets
import shutil
import tempfile
import base64

# `configparser` solo lo usa la autorización de Google Drive (leer y escribir
# el rclone.conf sin llevarse por delante otros remotos). Es librería estándar:
# no añade dependencias.
import configparser
import ssl
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
import socket  # socket.timeout: el tiempo agotado del generador de audio
from concurrent.futures import ThreadPoolExecutor
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

# Núcleo IA común (fuente maestra NucleoIA, incorporado versionado en
# nucleo_ia/ con su manifiesto _origen.json). Aquí sólo cambia QUIÉN
# ejecuta: mismas firmas, mismos retornos, misma semántica.
#
# OJO con la ruta: quien arranca por `app.py` ya mete la carpeta del paquete
# en `sys.path`, pero quien carga ESTE fichero por ruta —las suites de
# `herramientas/` y los verificadores— no. Se garantiza aquí, con el mismo
# criterio que se usa con `motor/` unas líneas más abajo, para que
# `import nucleo_ia` resuelva siempre y el núcleo viaje junto al servidor.
_RAIZ_APP = os.path.dirname(os.path.abspath(__file__))
if _RAIZ_APP not in sys.path:
    sys.path.append(_RAIZ_APP)

import nucleo_ia

BASE = os.path.dirname(os.path.abspath(__file__))

# Motor de importación (yt-dlp) VENDORIZADO junto al código.
#
# En la Raspberry el contenedor trae solo Python estándar: no hay yt-dlp y no
# se puede instalar sin reconstruir la imagen del add-on. Copiar el motor a
# `motor/` —que vive en la carpeta compartida, donde ya vive el código— lo
# hace disponible sin tocar la imagen ni el contenedor, y desinstalarlo es
# borrar esa carpeta. Si la carpeta no está, no pasa absolutamente nada.
CARPETA_MOTOR = os.path.join(BASE, "motor")
if os.path.isdir(CARPETA_MOTOR) and CARPETA_MOTOR not in sys.path:
    sys.path.append(CARPETA_MOTOR)

# Capa común de identificación musical (v15.17.0). Vive en motor/ junto al
# código, como yt-dlp: si no está, la app sigue funcionando igual y el
# identificador responde que no está disponible en lugar de romperse.
try:
    import identificacion_audio as _ident
except Exception:  # pragma: no cover - sólo si falta el fichero
    _ident = None

# Carpeta de DATOS. En el Mac vale lo mismo que la del programa; en la
# Raspberry Pi se pone aparte (MDS_DATOS) para que los datos vivan en un
# sitio que sobreviva a reinstalar el add-on y que Home Assistant pueda
# incluir en sus copias de seguridad. Aquí solo hay datos (usuarios,
# claves, ajustes): nunca se escribe código.
DATOS = os.environ.get("MDS_DATOS") or BASE
try:
    if not os.path.isdir(DATOS):
        os.makedirs(DATOS, exist_ok=True)
    try:
        os.chmod(DATOS, 0o700)  # aquí hay contraseñas y claves
    except OSError:
        pass
except OSError:
    DATOS = BASE


def _cerrar_permisos_datos():
    """Deja los ficheros de datos en 0600, también los que ya existían.

    El `chmod(DATOS, 0700)` de arriba protege la carpeta, pero si dentro hay un
    fichero escrito por una versión anterior —o por una herramienta externa— con
    el 0644 por defecto, ese fichero sigue siendo legible para cualquier usuario
    de la máquina. Aquí se recorren todos y se cierran.

    Solo se tocan los ficheros de DATOS, y si el servidor corre con otro dueño
    que el que los creó el `chmod` falla sin romper nada: se ignora y se sigue
    (es una defensa, no una función de la app).
    """
    if not os.path.isdir(DATOS):
        return
    try:
        nombres = os.listdir(DATOS)
    except OSError:
        return
    for n in nombres:
        ruta = os.path.join(DATOS, n)
        try:
            if not os.path.isfile(ruta):
                continue
            modo = os.stat(ruta).st_mode & 0o777
            if modo != 0o600:
                os.chmod(ruta, 0o600)
        except OSError:
            continue


def _d(nombre):
    """Ruta de un fichero de datos."""
    return os.path.join(DATOS, nombre)


def _json_seguro(ruta, datos, modo=0o600):
    """Escribe un JSON de datos ATOMICO y con permisos cerrados (0600).

    Todos los ficheros de esta carpeta tienen cosas que no son para cualquiera
    que se siente en el Mac: claves, correos, tokens de baja, proyectos de cada
    persona. El 0644 que da el sistema por defecto los deja legibles para
    cualquier usuario de la máquina, así que aquí se fuerza 0600 —el servidor
    los lee con el mismo usuario, no necesita más—.

    La escritura es temporal + `os.replace`: si algo falla a mitad, el fichero
    bueno sigue en su sitio en vez de quedar vacío o a medias.
    """
    tmp = ruta + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(datos, f, ensure_ascii=False, indent=1)
    try:
        os.chmod(tmp, modo)
    except OSError:
        pass
    os.replace(tmp, ruta)


ARCHIVO_ACCESO = _d("acceso.json")
ARCHIVO_IA_GROQ = _d("ia_groq.key")
# Clave de NVIDIA (Step 5 Preview). Mismo patrón que la de Groq: SOLO en
# datos/, permisos 0600, leída en cada llamada (sin reinicio) y prohibida
# para el HTTP (NUNCA_SERVIR). Su valor nunca sale por ningún endpoint.
ARCHIVO_IA_NVIDIA = _d("ia_nvidia.key")
# Clave de Runcomputer (v15.20.39). Mismo patrón: SOLO en datos/, 0600,
# leída en cada llamada (sin reinicio) y prohibida para el HTTP.
ARCHIVO_IA_RUNCOMPUTER = _d("ia_runcomputer.key")
# Clave de FreeInference (v15.20.40). Mismo patrón: SOLO en datos/, 0600,
# leída en cada llamada y prohibida para el HTTP.
ARCHIVO_IA_FREEINFERENCE = _d("ia_freeinference.key")
# IA en tiempo real (Administración): estado VERIFICADO de cada modelo.
# Contiene fechas y causas, nunca credenciales. Se sirve por su endpoint de
# administrador; igualmente va en NUNCA_SERVIR por si acaso.
ARCHIVO_IA_TIEMPO = _d("ia_tiempo_real.json")
# Audio generado por IA externa (Compositor musical). La clave vive SOLO aquí,
# igual que la de Groq: sin ella el endpoint responde «no configurado» y el
# compositor sigue funcionando con su síntesis local. Nunca se inventa clave.
ARCHIVO_IA_AUDIO = _d("ia_audio.key")
ARCHIVO_CLAVES_PRO = _d("claves_pro.json")
ARCHIVO_USO_IA = _d("uso_ia.jsonl")
ARCHIVO_CONFIG = _d("config.json")
# Estado OPERATIVO de cortacircuitos de IA: pausas, clase, motivo corto y
# marcas de tiempo. NUNCA credenciales, tokens ni respuestas de proveedores.
ARCHIVO_IA_ESTADO = _d("ia_estado_fuentes.json")
# Permisos individuales de IA (qué usuario puede usarla y por qué no).
# Vive en su propio fichero A PROPÓSITO: no se escribe dentro de usuarios.json
# ni de free_prueba.json, para que bloquear a alguien no toque ni un byte de
# sus datos de cuenta. Borrar este fichero deja a todo el mundo permitido.
ARCHIVO_IA_USUARIOS = _d("ia_usuarios.json")
# Registro de acciones administrativas sobre la IA (quién cambió qué y cuándo).
ARCHIVO_IA_ADMIN_LOG = _d("ia_admin_log.jsonl")
ARCHIVO_PRO = _d("pro_solicitudes.json")
ARCHIVO_SMTP = _d("smtp.json")
ARCHIVO_USUARIOS = _d("usuarios.json")
ARCHIVO_PROYECTOS = _d("proyectos_usuarios.json")
# Los proyectos que uno guarda para sí mismo. DISTINTO a propósito del anterior:
# ese es la copia que el administrador puede ver (con consentimiento), y este es
# el sitio donde el proyecto vive cuando el cliente decide no guardarlo en el
# navegador. Que sean dos ficheros, y no uno con dos campos, es lo que permite
# que borrar la copia que ve el admin **no** toque la copia propia.
ARCHIVO_MIS_PROYECTOS = _d("mis_proyectos.json")
# Registro central de la prueba gratuita de 7 días. Es OPERATIVO: correo,
# fechas, estado, dispositivos y señales mínimas de IP. Nunca credenciales ni
# contraseñas.
ARCHIVO_FREE = _d("free_prueba.json")
# Configuración de los proveedores de acceso externo (Google, Apple,
# Microsoft). Contiene los Client ID y los secretos: NUNCA se sirve por ruta
# estática y nunca se devuelve al navegador.
ARCHIVO_OIDC = _d("oidc.json")
# Claves RSA para FIRMAR los id_token de los proveedores simulados en las
# pruebas. No existe en producción: sólo la crean las pruebas.
ARCHIVO_OIDC_PRUEBAS = _d("oidc_pruebas.json")
# Códigos para restablecer la contraseña de una cuenta con usuario y clave.
# Igual que la prueba Free: se guarda el HASH del código, nunca el código ni
# la contraseña, y el fichero no se sirve por ruta estática.
ARCHIVO_RECUPERACION = _d("recuperaciones.json")
# Audio de los proyectos, asociado a cuenta y proyecto. El ÍNDICE es operativo;
# los binarios viven fuera de los ficheros de datos y su nombre lo genera el
# servidor. Ninguno de los dos se sirve por ruta estática.
ARCHIVO_AUDIO_NUBE = _d("audio_nube.json")
RUTA_AUDIO_NUBE = _d("audio_nube")
# Tope razonable por archivo: cubre una canción larga en MP3/WAV sin llenar la
# Raspberry. El audio de vídeo no entra aquí.
MAX_AUDIO_NUBE = 64 * 1024 * 1024
MAX_MIS_PROYECTOS = 50  # por usuario, para que no crezca sin fin
TIMEOUT = 12  # segundos por descarga
MAX_PAGINA = 3 * 1024 * 1024  # 3 MB para páginas HTML
MAX_ARCHIVO = 15 * 1024 * 1024  # 15 MB para PDFs/docx
MAX_LOTE = 24  # tope de ítems por consulta
MAX_HILOS = 6
MAX_PROYECTO = 4 * 1024 * 1024  # 4 MB por proyecto compartido
# --- ruta de cómputo (J16) -------------------------------------------------
# El WAV que se manda a /api/computo/analisis se analiza y se TIRA: no se
# guarda. 48 MB caben un tema de competición de 4 minutos en estéreo 44,1 kHz
# (≈42 MB); para más, el cliente puede mandar solo el canal 0 (mono), que es
# el único que el análisis usa.
MAX_AUDIO = 48 * 1024 * 1024
COMPUTO_TIMEOUT_S = 120  # segundos por análisis
RUTA_COMPUTO = os.path.join(BASE, "herramientas", "computo_analisis.js")
SAL_ITER = 200_000  # PBKDF2
SES_DIAS = 30
COOKIE = "mds_sesion"
BLOQUEO_FALLOS = 10
BLOQUEO_SEGUNDOS = 120

# Dominios oficiales a los que se puede consultar (nada más).
HOSTS_OK = {
    "fep.es",
    "www.fep.es",
    "worldskate.org",
    "www.worldskate.org",
    "sk8info.org.au",
    "www.sk8info.org.au",
    "fcpatinatge.cat",
    "www.fcpatinatge.cat",
    "fcpatinaje.org",
    "www.fcpatinaje.org",
    "fpcv.es",
    "www.fpcv.es",
}
# Dominios de IA (separados de las fuentes oficiales).
HOSTS_IA = {
    "api.groq.com",
    "vireonix.ai",
    "www.vireonix.ai",
    # Audio con IA externa (Compositor): solo este dominio, y solo se
    # alcanza si el administrador ha puesto la clave. Sin ella el
    # endpoint ni siquiera intenta salir.
    "api.stability.ai",
    # FreeLLMAPI: router LOCAL (el de la misma máquina que corre
    # este servidor). La URL la fija el administrador en config
    # («ia.freellmapi_url») y solo se aceptan estos hosts para
    # que la allowlist siga cerrando la puerta a lo demás.
    "127.0.0.1",
    "localhost",
    # FreeLLMAPI como app independiente de Home Assistant
    # (local_freellmapi): el nombre que el DNS interno de contenedores
    # resuelve hasta su IP privada. Su puerto 3001 NO está publicado,
    # así que solo es alcanzable desde las otras apps de la red interna,
    # nunca desde la LAN ni desde Internet.
    "local-freellmapi",
    # NVIDIA (Step 5 Preview): generación de texto por API
    # OpenAI-compatible. Sin esta línea la allowlist corta la llamada
    # ANTES de salir, igual que con los demás proveedores.
    "integrate.api.nvidia.com",
    # Runcomputer (v15.20.39): API OpenAI-compatible; aquí solo se
    # usan sus modelos GRATUITOS (deepseek-v4.1-flash-1017 y
    # subq-savant-1.4-free). La clave va en datos/ia_runcomputer.key.
    "api.runcomputer.id",
    # FreeInference (v15.20.40): OpenAI-compatible. Su Cloudflare exige
    # User-Agent de NAVEGADOR (con el de Python responde 403/1010). La
    # clave va en datos/ia_freeinference.key.
    "freeinference.org",
}
# Dominios de la BIBLIOTECA (también separados).
#
# Van aparte de HOSTS_OK a propósito. La allowlist de fuentes oficiales es corta
# y está llena de dominios comprobados uno por uno; si Drive entrara en ella, el
# proxy de la Biblioteca podría pedir cualquier cosa de Drive sin que nadie se
# entere. Aquí se comprueba solo contra lo que se puede pedir, que es la página
# de una CARPETA, y el resultado es texto: nunca audio.
#
# Que un dominio esté aquí NO dice nada sobre los derechos de lo que contiene.
# Solo dice que MDS puede leer su catálogo.
HOSTS_BIBLIOTECA = {
    "drive.google.com",
    "docs.google.com",
}
GROQ_URL = "https://api.groq.com/openai/v1/chat/completions"
# Audio con IA externa para el Compositor (§ Compositor musical). Es la ÚNICA
# puerta a un generador de música; sin clave está INERTE y lo dice.
# Stable Audio (Stability AI): text-to-audio por HTTP simple, con condiciones
# de uso comercial en su plan de pago. Elegido frente a otros porque el
# endpoint es un POST plano con Bearer (nada de SDK ni modelos en local),
# admite instrumental y duración en segundos, y devuelve audio ya codificado.
URL_IA_AUDIO = "https://api.stability.ai/v2beta/audio/stable-audio-2.0/text-to-audio"
IA_AUDIO_MODELO = "stable-audio-2.0"
IA_AUDIO_DURACION_MAX = 190  # s: tope del propio modelo

# Mensajes que el SERVIDOR manda al navegador, en los cuatro idiomas de la
# app. Los escribe el servidor (no el diccionario del front), así que la
# traducción se decide aquí.
# El servidor los elige con _idioma_navegador (la cookie mds_idioma que deja
# el selector y, si no viene, Accept-Language), igual que la pantalla de
# acceso. Antes salían en español fijo y el usuario veía un castellano suelto
# en mitad de una pantalla traducida. Estos textos viajan al navegador: son
# de los pocos que escribe el servidor y no el diccionario del front.
MSG_API = {
    "sin_descripcion": {
        "es": "falta la descripción de la música",
        "ca": "falta la descripció de la música",
        "eu": "musikaren deskribapena falta da",
        "gl": "falta a descrición da música",
    },
    "sin_clave": {
        "es": "sin clave de audio (falta ia_audio.key)",
        "ca": "sense clau d'àudio (falta ia_audio.key)",
        "eu": "audio-gak ez du kluserik (ia_audio.key falta)",
        "gl": "sen clave de audio (falta ia_audio.key)",
    },
    "no_configurado": {
        "es": "no hay generador de audio configurado (falta ia_audio.key)",
        "ca": "no hi ha generador d'àudio configurat (falta ia_audio.key)",
        "eu": "ez dago audio-sortzailerik konfiguratuta (ia_audio.key falta)",
        "gl": "non hai xerador de audio configurado (falta ia_audio.key)",
    },
    "clave_rechazada": {
        "es": "clave rechazada por el proveedor",
        "ca": "el proveïdor ha rebutjat la clau",
        "eu": "hornitzaileak giltza ukatu du",
        "gl": "o provedor rexeitou a clave",
    },
    "sin_creditos": {
        "es": "sin créditos en el proveedor",
        "ca": "el proveïdor no té crèdits",
        "eu": "hornitzaileak krediturik ez du",
        "gl": "o provedor non ten créditos",
    },
    "cuenta_no_permitida": {
        "es": "el proveedor no permite esta cuenta",
        "ca": "el proveïdor no permet aquest compte",
        "eu": "hornitzaileak ez du kontu hau onartzen",
        "gl": "o provedor non permite esta conta",
    },
    "limite": {
        "es": "límite del proveedor alcanzado",
        "ca": "s'ha assolit el límit del proveïdor",
        "eu": "hornitzailearen mugara iritsi da",
        "gl": "acadouse o límite do provedor",
    },
    "error_proveedor": {
        "es": "error del proveedor (HTTP %d)",
        "ca": "error del proveïdor (HTTP %d)",
        "eu": "hornitzailearen errorea (HTTP %d)",
        "gl": "erro do provedor (HTTP %d)",
    },
    "sin_respuesta": {
        "es": "sin respuesta del proveedor de audio",
        "ca": "el proveïdor d'àudio no respon",
        "eu": "audio-hornitzaileak ez du erantzuten",
        "gl": "o provedor de audio non responde",
    },
    "demasiado_grande": {
        "es": "el proveedor devolvió más de %d MB",
        "ca": "el proveïdor ha tornat més de %d MB",
        "eu": "hornitzaileak %d MB baino gehiago itzuli ditu",
        "gl": "o provedor devolveu máis de %d MB",
    },
    "sin_audio": {
        "es": "el proveedor no devolvió audio (Content-Type: %s)",
        "ca": "el proveïdor no ha tornat àudio (Content-Type: %s)",
        "eu": "hornitzaileak ez du audiorik itzuli (Content-Type: %s)",
        "gl": "o provedor non devolveu audio (Content-Type: %s)",
    },
    "log_peticiones2": {
        "es": "%d peticiones el %s (mediana %d)",
        "ca": "%d peticions el %s (mediana %d)",
        "eu": "%s-ko %d eskaera (mediana %d)",
        "gl": "%d peticións o %s (mediana %d)",
    },
    "log_pico2": {
        "es": "%d peticiones en 10 min (límite %d)",
        "ca": "%d peticions en 10 min (límit %d)",
        "eu": "10 minutuko %d eskaera (muga %d)",
        "gl": "%d peticións en 10 min (límite %d)",
    },
    "log_cat_ok": {
        "es": "catálogo autenticado (%d modelos; SkateDS usa %s)",
        "ca": "catàleg autenticat (%d models; SkateDS fa servir %s)",
        "eu": "katalogo autentikatua (%d modelo; SkateDS %s erabiltzen du)",
        "gl": "catálogo autenticado (%d modelos; SkateDS usa %s)",
    },
    "log_cat": {
        "es": "catálogo autenticado",
        "ca": "catàleg autenticat",
        "eu": "katalogo autentikatua",
        "gl": "catálogo autenticado",
    },
    "log_cat_router": {
        "es": "catálogo del router",
        "ca": "catàleg del router",
        "eu": "router-aren katalogoa",
        "gl": "catálogo do router",
    },
    "log_cat_opencode": {
        "es": "catálogo del cliente OpenCode",
        "ca": "catàleg del client d'OpenCode",
        "eu": "OpenCode bezeroaren katalogoa",
        "gl": "catálogo do cliente OpenCode",
    },
    "ad_no_guardar2": {
        "es": "no se pudo guardar: ",
        "ca": "no s'ha pogut guardar: ",
        "eu": "ezin izan da gorde: ",
        "gl": "non se puido gardar: ",
    },
    "ad_router_no": {
        "es": "no se pudo comprobar el router (%s)",
        "ca": "no s'ha pogut comprovar el router (%s)",
        "eu": "ezin izan da router-a egiaztatu (%s)",
        "gl": "non se puido comprobar o router (%s)",
    },
    "ad_cred_no_cat": {
        "es": "la credencial no abre el catálogo",
        "ca": "la credencial no obre el catàleg",
        "eu": "kredentzialak ez du katalogoa irekitzen",
        "gl": "a credencial non abre o catálogo",
    },
    "log_fallos": {
        "es": "%d de %d últimas llamadas fallaron",
        "ca": "%d de %d darreres crides han fallat",
        "eu": "%d/%d azken deiak huts egin du",
        "gl": "%d de %d últimas chamadas fallaron",
    },
    "log_peticiones": {
        "es": "%d peticiones el %s (mediana %d)",
        "ca": "%d peticions el %s (mediana %d)",
        "eu": "%s-ko %d eskaera (mediana %d)",
        "gl": "%d peticións o %s (mediana %d)",
    },
    "log_pico": {
        "es": "bloqueo automático: %d peticiones en 10 min (límite %d)",
        "ca": "bloqueig automàtic: %d peticions en 10 min (límit %d)",
        "eu": "blokeo automatikoa: 10 minutuko %d eskaera (muga %d)",
        "gl": "bloqueo automático: %d peticións en 10 min (límite %d)",
    },
    "ad_falta_capa": {
        "es": "falta la capa",
        "ca": "falta la capa",
        "eu": "geruza falta da",
        "gl": "falta a capa",
    },
    "ad_tipo_temp": {
        "es": "tipo o temporada no válidos",
        "ca": "tipus o temporada no vàlids",
        "eu": "mota edo denboraldi baliogabea",
        "gl": "tipo ou tempada non válidos",
    },
    "ad_clave_correo": {
        "es": "clave y correo válidos",
        "ca": "clau i correu vàlids",
        "eu": "giltza eta posta baliozkoak dira",
        "gl": "clave e correo válidos",
    },
    "ad_seg_num": {
        "es": "los segundos del aviso de novedades tienen que ser un número",
        "ca": "els segons de l'avís de novetats han de ser un número",
        "eu": "berrien abisuaren segundoak zenbaki bat izan behar dute",
        "gl": "os segundos do aviso de novidades teñen que ser un número",
    },
    "ad_seg_rango": {
        "es": "los segundos del aviso de novedades tienen que estar entre 3 y 60",
        "ca": "els segons de l'avís de novetats han d'estar entre 3 i 60",
        "eu": "berrien abisuaren segundoak 3 eta 60 artean egon behar dira",
        "gl": "os segundos do aviso de novidades teñen que estar entre 3 e 60",
    },
    "ad_url_base": {
        "es": "la URL base tiene que empezar por http:// o https://",
        "ca": "la URL base ha de començar per http:// o https://",
        "eu": "oinarrizko URLak http:// edo https://-rekin hasi behar du",
        "gl": "a URL base ten que empezar por http:// ou https://",
    },
    "ad_num": {
        "es": "%s tiene que ser un número",
        "ca": "%s ha de ser un número",
        "eu": "%s zenbaki bat izan behar da",
        "gl": "%s ten que ser un número",
    },
    "ad_sin_asunto": {
        "es": "falta el asunto",
        "ca": "falta l'assumpte",
        "eu": "gaia falta da",
        "gl": "falta o asunto",
    },
    "ad_sin_cuerpo": {
        "es": "falta el cuerpo del mensaje",
        "ca": "falta el cos del missatge",
        "eu": "mezuaren gorputza falta da",
        "gl": "falta o corpo da mensaxe",
    },
    "ad_sin_usuarios": {
        "es": "no hay ningún usuario al que enviar",
        "ca": "no hi ha cap usuari a qui enviar",
        "eu": "ez dago bidaltzeko erabiltzailerik",
        "gl": "non hai ningún usuario ao que enviar",
    },
    "ad_ninguno_correo": {
        "es": "ninguno de los elegidos puede recibir el correo (sin dirección válida o dados de baja)",
        "ca": "cap dels elegits pot rebre el correu (sense adreça vàlida o donats de baixa)",
        "eu": "hautatutako bat ere ez da posta jaso ahal (helbide baliogabea edo baja emanda)",
        "gl": "ningún dos elixidos pode recibir o correo (sen enderezo válido ou dados de baixa)",
    },
    "ad_escribe_antes": {
        "es": "escribe primero el mensaje",
        "ca": "escriu primer el missatge",
        "eu": "idatzi mezua lehenengo",
        "gl": "escribe primeiro a mensaxe",
    },
    "ad_oauth": {
        "es": "hacen falta client_id y client_secret",
        "ca": "calen client_id i client_secret",
        "eu": "client_id eta client_secret behar dira",
        "gl": "fan falta client_id e client_secret",
    },
    "ad_accion": {
        "es": "acción desconocida",
        "ca": "acció desconeguda",
        "eu": "ekintza ezezaguna",
        "gl": "acción descoñecida",
    },
    "ad_indice": {
        "es": "índice de error no válido",
        "ca": "índex d'error no vàlid",
        "eu": "errore-indize baliogabea",
        "gl": "índice de erro non válido",
    },
    "ad_registro": {
        "es": "no se pudo escribir el registro de uso",
        "ca": "no s'ha pogut escriure el registre d'ús",
        "eu": "ezin izan da erabileraren erregistroa idatzi",
        "gl": "non se puido escribir o rexistro de uso",
    },
    "ad_sin_ffmpeg": {
        "es": "no hay binario de FFmpeg disponible",
        "ca": "no hi ha binari de FFmpeg disponible",
        "eu": "ez dago FFmpeg bitarrerik erabilgarri",
        "gl": "non hai binario de FFmpeg dispoñible",
    },
    "ad_ffmpeg_no": {
        "es": "_ruta_ffmpeg() no encontró ninguno",
        "ca": "_ruta_ffmpeg() no n'ha trobat cap",
        "eu": "_ruta_ffmpeg() ez du aurkitu",
        "gl": "_ruta_ffmpeg() non atopou ningún",
    },
    "ad_sin_funcion": {
        "es": "falta la función",
        "ca": "falta la funció",
        "eu": "funtzioa falta da",
        "gl": "falta a función",
    },
    "ad_no_guardar": {
        "es": "no se pudo guardar: %s",
        "ca": "no s'ha pogut guardar: %s",
        "eu": "ezin izan da gorde: %s",
        "gl": "non se puido gardar: %s",
    },
    "ad_sin_fuentes": {
        "es": "no se ha recibido ninguna fuente",
        "ca": "no s'ha rebut cap font",
        "eu": "ez da iturririk jaso",
        "gl": "non se recibiu ningunha fonte",
    },
    "ad_fuente_sin": {
        "es": "fuente sin comprobación propia: ",
        "ca": "font sense comprovació pròpia: ",
        "eu": "egiaztapen propiorik gabeko iturria: ",
        "gl": "fonte sen comprobación propia: ",
    },
    "ad_clave_tam": {
        "es": "la clave no tiene un tamaño razonable (se esperaba entre 20 y 200 caracteres)",
        "ca": "la clau no té una mida raonable (s'esperava entre 20 i 200 caràcters)",
        "eu": "giltzak ez du tamaina arrazoizkorrik (20 eta 200 karaktere artean espero zen)",
        "gl": "a clave non ten un tamaño razoable (esperábase entre 20 e 200 caracteres)",
    },
    "ad_clave_ya": {
        "es": "esa clave ya está guardada",
        "ca": "aquesta clau ja està guardada",
        "eu": "giltza hori gordeta dago",
        "gl": "esa clave xa está gardada",
    },
    "ad_sin_usuario": {
        "es": "falta el usuario",
        "ca": "falta l'usuari",
        "eu": "erabiltzailea falta da",
        "gl": "falta o usuario",
    },
    "ad_novedad_no": {
        "es": "esa novedad no existe",
        "ca": "aquesta novetat no existeix",
        "eu": "berri hori ez da existitzen",
        "gl": "esa novidade non existe",
    },
    "ad_titulo_vacio": {
        "es": "el título de la novedad no puede quedar vacío",
        "ca": "el títol de la novetat no pot quedar buit",
        "eu": "berriaren izenburua ezin da hutsik izan",
        "gl": "o título da novidade non pode quedar baleiro",
    },
    "ad_vistas": {
        "es": "el número de visualizaciones tiene que ser un entero entre 1 y 1000000",
        "ca": "el nombre de visualitzacions ha de ser un enter entre 1 i 1000000",
        "eu": "ikustaldien kopuruak 1 eta 1000000 arteko osokoa izan behar du",
        "gl": "o número de visualizacións ten que ser un enteiro entre 1 e 1000000",
    },
    "ad_fecha": {
        "es": "la fecha tiene que tener forma AAAA-MM-DD",
        "ca": "la data ha de tenir forma AAAA-MM-DD",
        "eu": "datak AAAA-MM-DD forma izan behar du",
        "gl": "a data ten que ter forma AAAA-MM-DD",
    },
    "ad_proveedor": {
        "es": "proveedor no reconocido",
        "ca": "proveïdor no reconegut",
        "eu": "ezagutzen ez den hornitzailea",
        "gl": "provedor non recoñecido",
    },
    "ad_solicitud_no": {
        "es": "solicitud no encontrada",
        "ca": "sol·licitud no trobada",
        "eu": "eskaera ez da aurkitu",
        "gl": "solicitude non atopada",
    },
    "ad_sin_clave_email": {
        "es": "no hay clave para ese email",
        "ca": "no hi ha clau per a aquest correu",
        "eu": "ez dago giltzarik posta horrentzat",
        "gl": "non hai clave para ese correo",
    },
    "ad_estructura": {
        "es": "estructura no válida",
        "ca": "estructura no vàlida",
        "eu": "egitura baliogabea",
        "gl": "estrutura non válida",
    },
    "ad_duracion": {
        "es": "duración no numérica en %s/%s/%s",
        "ca": "durada no numèrica a %s/%s/%s",
        "eu": "%s/%s/%s zenbaki okerreko iraupena",
        "gl": "duración non numérica en %s/%s/%s",
    },
    "ad_temporada": {
        "es": "temporada no válida",
        "ca": "temporada no vàlida",
        "eu": "denboraldi baliogabea",
        "gl": "tempada non válida",
    },
    "ad_regl_no_leer": {
        "es": "no se pudieron leer los reglamentos de %s (%s)",
        "ca": "no es van poder llegir els reglaments de %s (%s)",
        "eu": "ezin izan dira %s-(e)ngo araudiak irakurri (%s)",
        "gl": "non se puideron ler os regulamentos de %s (%s)",
    },
    "ad_smtp": {
        "es": "host, usuario y contraseña son obligatorios",
        "ca": "host, usuari i contrasenya són obligatoris",
        "eu": "ostalaria, erabiltzailea eta pasahitza derrigorrezkoak dira",
        "gl": "host, usuario e contrasinal son obrigatorios",
    },
    "ad_smtp_no": {
        "es": "SMTP no configurado",
        "ca": "SMTP no configurat",
        "eu": "SMTP konfiguratu gabe",
        "gl": "SMTP non configurado",
    },
    "ad_usuario_no": {
        "es": "usuario no encontrado",
        "ca": "usuari no trobat",
        "eu": "erabiltzailea ez da aurkitu",
        "gl": "usuario non atopado",
    },
    "ad_clave_8": {
        "es": "la clave necesita 8+ caracteres",
        "ca": "la clau necessita 8+ caràcters",
        "eu": "giltzak 8+ karaktere behar ditu",
        "gl": "a clave necesita 8+ caracteres",
    },
    "ad_usuario_ok": {
        "es": "usuario actualizado",
        "ca": "usuari actualitzat",
        "eu": "erabiltzailea eguneratuta",
        "gl": "usuario actualizado",
    },
    "ad_rol": {
        "es": "rol inválido (admin|pro|free)",
        "ca": "rol no vàlid (admin|pro|free)",
        "eu": "rol baliogabea (admin|pro|free)",
        "gl": "rol non válido (admin|pro|free)",
    },
    "ad_usuario_clave": {
        "es": "usuario obligatorio y clave de 8+ caracteres",
        "ca": "usuari obligatori i clau de 8+ caràcters",
        "eu": "erabiltzailea derrigorrezkoa eta giltza 8+ karakterekoa",
        "gl": "usuario obrigatorio e clave de 8+ caracteres",
    },
    "ad_sin_arroba": {
        "es": "el usuario no puede llevar @",
        "ca": "l'usuari no pot portar @",
        "eu": "erabiltzaileak ezin du @ eraman",
        "gl": "o usuario non pode levar @",
    },
    "ad_usuario_ya": {
        "es": "ese usuario ya existe",
        "ca": "aquest usuari ja existeix",
        "eu": "erabiltzaile hori dagoeneko existitzen da",
        "gl": "ese usuario xa existe",
    },
    "ad_email_ya": {
        "es": "ese email ya está registrado",
        "ca": "aquest correu ja està registrat",
        "eu": "posta hori erregistratuta dago",
        "gl": "ese correo xa está rexistrado",
    },
    "ia_no_hay_nvidia": {
        "es": "no hay clave de NVIDIA (falta ia_nvidia.key)",
        "ca": "no hi ha clau de NVIDIA (falta ia_nvidia.key)",
        "eu": "ez dago NVIDIA giltzarik (ia_nvidia.key falta)",
        "gl": "non hai clave de NVIDIA (falta ia_nvidia.key)",
    },
    "ia_no_hay_freellm": {
        "es": "no hay token de FreeLLMAPI",
        "ca": "no hi ha token de FreeLLMAPI",
        "eu": "ez dago FreeLLMAPI tokenik",
        "gl": "non hai token de FreeLLMAPI",
    },
    "rol_bloqueado": {
        "es": "usuario bloqueado",
        "ca": "usuari bloquejat",
        "eu": "erabiltzaile blokeatua",
        "gl": "usuario bloqueado",
    },
    "nov_falta": {
        "es": "falta la novedad",
        "ca": "falta la novetat",
        "eu": "berria falta da",
        "gl": "falta a novidade",
    },
    "sheet_nombre": {
        "es": "nombre de hoja no válido",
        "ca": "nom de full no vàlid",
        "eu": "orri-izen baliogabea",
        "gl": "nome de folla non válido",
    },
    "sheet_solo_admin": {
        "es": "solo el administrador puede actualizar las hojas oficiales",
        "ca": "només l'administrador pot actualitzar els fulls oficials",
        "eu": "administratzaileak baino ezin ditu oficizko orriak eguneratu",
        "gl": "só o administrador pode actualizar as follas oficiais",
    },
    "ia_sin_freellm": {
        "es": "sin token de FreeLLMAPI (falta freellmapi.token)",
        "ca": "sense token de FreeLLMAPI (falta freellmapi.token)",
        "eu": "FreeLLMAPI tokenik ez (freellmapi.token falta)",
        "gl": "sen token de FreeLLMAPI (falta freellmapi.token)",
    },
    "ia_router_sin_claves": {
        "es": "router sin claves de proveedor: responde pero no puede generar",
        "ca": "el router no té claus de proveïdor: respon però no pot generar",
        "eu": "router-ak ez du hornitzaileen giltzik: erantzun, baina ezin du sortu",
        "gl": "router sen claves de provedor: responde pero non pode xerar",
    },
    "ia_sin_opencode": {
        "es": "no hay cliente de OpenCode en este equipo",
        "ca": "no hi ha client d'OpenCode en aquest equip",
        "eu": "ez dago OpenCode bezerorik talde honetan",
        "gl": "non hai cliente de OpenCode neste equipo",
    },
    "ia_sin_nvidia": {
        "es": "sin clave de NVIDIA (falta ia_nvidia.key)",
        "ca": "sense clau de NVIDIA (falta ia_nvidia.key)",
        "eu": "NVIDIAren giltzik ez (ia_nvidia.key falta)",
        "gl": "sen clave de NVIDIA (falta ia_nvidia.key)",
    },
    "ia_no_hay_runcomputer": {
        "es": "no hay clave de Runcomputer (falta ia_runcomputer.key)",
        "ca": "no hi ha clau de Runcomputer (falta ia_runcomputer.key)",
        "eu": "ez dago Runcomputer giltzarik (ia_runcomputer.key falta)",
        "gl": "non hai clave de Runcomputer (falta ia_runcomputer.key)",
    },
    "ia_sin_runcomputer": {
        "es": "sin clave de Runcomputer (falta ia_runcomputer.key)",
        "ca": "sense clau de Runcomputer (falta ia_runcomputer.key)",
        "eu": "Runcomputerren giltzik ez (ia_runcomputer.key falta)",
        "gl": "sen clave de Runcomputer (falta ia_runcomputer.key)",
    },
    "ia_no_hay_freeinference": {
        "es": "no hay clave de FreeInference (falta ia_freeinference.key)",
        "ca": "no hi ha clau de FreeInference (falta ia_freeinference.key)",
        "eu": "ez dago FreeInference giltzarik (ia_freeinference.key falta)",
        "gl": "non hai clave de FreeInference (falta ia_freeinference.key)",
    },
    "ia_sin_freeinference": {
        "es": "sin clave de FreeInference (falta ia_freeinference.key)",
        "ca": "sense clau de FreeInference (falta ia_freeinference.key)",
        "eu": "FreeInferenceren giltzik ez (ia_freeinference.key falta)",
        "gl": "sen clave de FreeInference (falta ia_freeinference.key)",
    },
    "ia_nvidia_resp": {
        "es": "sin respuesta de NVIDIA (%s)",
        "ca": "sense resposta de NVIDIA (%s)",
        "eu": "NVIDIAren erantzunik ez (%s)",
        "gl": "sen resposta de NVIDIA (%s)",
    },
    "computo_sin_cuerpo": {
        "es": "falta el audio: el cuerpo está vacío",
        "ca": "falta l'àudio: el cos està buit",
        "eu": "audioa falta da: gorputza hutsik dago",
        "gl": "falta o audio: o corpo está baleiro",
    },
    "computo_sin_arnes": {
        "es": "falta el arnés de cómputo (herramientas/computo_analisis.js)",
        "ca": "falta l'arnès de còmput (herramientas/computo_analisis.js)",
        "eu": "konputorako arnasa falta da (herramientas/computo_analisis.js)",
        "gl": "falta o arnés de cómputo (herramientas/computo_analisis.js)",
    },
    "computo_sin_motor": {
        "es": "sin_motor",
        "ca": "sense motor",
        "eu": "motorerik gabe",
        "gl": "sen motor",
    },
    "computo_sin_node": {
        "es": "el servidor no tiene node instalado; sin él la ruta de cómputo no puede ejecutar el motor",
        "ca": "el servidor no té node instal·lat; sense ell la ruta de còmput no pot executar el motor",
        "eu": "zerbitzariak ez du node instalatuta; hori gabe konputorako bideak ezin du motorea exekutatu",
        "gl": "o servidor non ten node instalado; sen el a ruta de cómputo non pode executar o motor",
    },
    "computo_tarda": {
        "es": "el análisis ha tardado más de %d s",
        "ca": "l'anàlisi ha trigat més de %d s",
        "eu": "analisiak %d s baino gehiago iraun du",
        "gl": "a análise tardou máis de %d s",
    },
    "computo_vacio": {
        "es": "el arnés devolvió un análisis vacío",
        "ca": "l'arnès ha tornat una anàlisi buida",
        "eu": "arnesak analisi huts bat itzuli du",
        "gl": "o arnés devolveu unha análise baleira",
    },
    "free_correo_mal": {
        "es": "correo no válido",
        "ca": "correu no vàlid",
        "eu": "posta baliogabea",
        "gl": "correo non válido",
    },
    "free_correo_largo": {
        "es": "correo demasiado largo",
        "ca": "correu massa llarg",
        "eu": "posta luzeegia da",
        "gl": "correo demasiado longo",
    },
    "free_codigo_pronto": {
        "es": "ya se ha enviado un código hace poco; espera un momento antes de pedir otro",
        "ca": "ja s'ha enviat un codi fa poc; espera un moment abans de demanar-ne un altre",
        "eu": "duela gutxi kode bat bidali da; itxaron momentu bat beste bat eskatu aurretik",
        "gl": "xa se enviou un código hai pouco; agarda un momento antes de pedir outro",
    },
    "free_demasiados": {
        "es": "demasiados códigos para este correo en la última hora; inténtalo más tarde",
        "ca": "massa codis per a aquest correu en la darrera hora; intenta-ho més tard",
        "eu": "ordubetean kode gehiegi posta horrentzat; saiatu beranduago",
        "gl": "demasiados códigos para este correo na última hora; inténtao máis tarde",
    },
    "free_ya_usado": {
        "es": "este dispositivo ya ha utilizado una prueba gratuita identificada",
        "ca": "aquest dispositiu ja ha utilitzat una prova gratuïta identificada",
        "eu": "gailu honek dagoeneko identifikatutako proba doako bat erabili du",
        "gl": "este dispositivo xa utilizou unha proba gratuíta identificada",
    },
    "free_red": {
        "es": "hay demasiadas pruebas gratuitas asociadas a esta red",
        "ca": "hi ha massa probes gratuïtes associades a aquesta xarxa",
        "eu": "sare honi lotutako proba doako gehiegi daude",
        "gl": "hai demasiadas probas gratuítas asociadas a esta rede",
    },
    "free_codigo_mal": {
        "es": "código no válido o caducado",
        "ca": "codi no vàlid o caducat",
        "eu": "kode baliogabea edo iraungitakoa",
        "gl": "código non válido ou caducado",
    },
    "free_sin_cuenta": {
        "es": "cuenta Free no encontrada",
        "ca": "compte Free no trobat",
        "eu": "Free konturik ez",
        "gl": "conta Free non atopada",
    },
    "free_sin_verificar": {
        "es": "correo sin verificar",
        "ca": "correu sense verificar",
        "eu": "egiaztatu gabeko posta",
        "gl": "correo sen verificar",
    },
    "free_caducada": {
        "es": "prueba caducada",
        "ca": "prova caducada",
        "eu": "proba iraungita",
        "gl": "proba caducada",
    },
    "oidc_sin_credencial": {
        "es": "falta la credencial del cliente OAuth (client_id y client_secret): se pone arriba y se guarda",
        "ca": "falta la credencial del client OAuth (client_id i client_secret): es posa a dalt i es guarda",
        "eu": "OAuth bezeroaren kredentziala falta da (client_id eta client_secret): goian jarri eta gorde",
        "gl": "falta a credencial do cliente OAuth (client_id e client_secret): ponse arriba e gárdase",
    },
    "oidc_sin_credencial2": {
        "es": "falta la credencial del cliente OAuth",
        "ca": "falta la credencial del client OAuth",
        "eu": "OAuth bezeroaren kredentziala falta da",
        "gl": "falta a credencial do cliente OAuth",
    },
    "oidc_sin_codigo": {
        "es": "Google no ha devuelto código",
        "ca": "Google no ha tornat cap codi",
        "eu": "Google-k ez du koderik itzuli",
        "gl": "Google non devolveu código",
    },
    "oidc_sin_state": {
        "es": "falta el state",
        "ca": "falta el state",
        "eu": "state-a falta da",
        "gl": "falta o state",
    },
    "oidc_state_mal": {
        "es": "el state no coincide: autorización empezada por otro navegador o caducada. Vuelve a empezar.",
        "ca": "el state no coincideix: autorització començada per un altre navegador o caducada. Torna a començar.",
        "eu": "state-a ez dator bat: beste nabigatzaile batek hasitako baimena edo iraungita. Hasi berriro.",
        "gl": "o state non coincide: autorización comezada por outro navegador ou caducada. Volve comezar.",
    },
    "oidc_sesion_cambio": {
        "es": "la sesión cambió desde que se empezó la autorización: vuelve a empezarla.",
        "ca": "la sessió ha canviat des que es va començar l'autorització: torna a començar-la.",
        "eu": "saioa aldatu egin da baimena hastetik: hasi berriro.",
        "gl": "a sesión cambiou desde que se comezou a autorización: volve comezala.",
    },
    "oidc_caducada": {
        "es": "la autorización ha caducado: vuelve a empezar",
        "ca": "l'autorització ha caducat: torna a començar",
        "eu": "baimena iraungi da: hasi berriro",
        "gl": "a autorización caducou: volve comezar",
    },
    "oidc_sin_permiso": {
        "es": "Google no ha devuelto autorización permanente: vuelve a empezar y acepta todos los permisos",
        "ca": "Google no ha tornat autorització permanent: torna a començar i accepta tots els permisos",
        "eu": "Google-k ez du baimen iraunkorrik itzuli: hasi berriro eta onartu baimen guztiak",
        "gl": "Google non devolveu autorización permanente: volve comezar e acepta todos os permisos",
    },
    "oidc_sin_cuenta": {
        "es": "no hay ninguna cuenta autorizada",
        "ca": "no hi ha cap compte autoritzat",
        "eu": "ez dago kontu baimendurik",
        "gl": "non hai ningunha conta autorizada",
    },
    "oidc_sin_rclone": {
        "es": "falta el fichero de configuración de rclone (se escribe al autorizar)",
        "ca": "falta el fitxer de configuració de rclone (s'escriu a l'autoritzar)",
        "eu": "rclone-ren konfigurazio-fitxategia falta da (baimenean idazten da)",
        "gl": "falta o ficheiro de configuración de rclone (escríbese ao autorizar)",
    },
    "rec_si_correo": {
        "es": "si el correo está registrado, recibirás un código",
        "ca": "si el correu està registrat, rebràs un codi",
        "eu": "posta erregistratuta badago, kode bat jasoko duzu",
        "gl": "se o correo está rexistrado, recibirás un código",
    },
    "rec_clave_corta": {
        "es": "la clave necesita 8 caracteres o más",
        "ca": "la clau necessita 8 caràcters o més",
        "eu": "giltzak 8 karaktere edo gehiago behar ditu",
        "gl": "a clave necesita 8 caracteres ou máis",
    },
    "rec_codigo_caducado": {
        "es": "el código ha caducado",
        "ca": "el codi ha caducat",
        "eu": "kodea iraungi da",
        "gl": "o código caducou",
    },
    "rec_demasiados": {
        "es": "demasiados intentos con este código",
        "ca": "massa intents amb aquest codi",
        "eu": "kode honekin saiakera gehiegi",
        "gl": "demasiados intentos con este código",
    },
    "sin_modulo": {
        "es": "módulo no disponible",
        "ca": "mòdul no disponible",
        "eu": "modulua ez dago erabilgarri",
        "gl": "módulo non dispoñible",
    },
    "adm_sin_correo": {
        "es": "esta cuenta no tiene correo al que enviar el código",
        "ca": "aquest compte no té cap correu on enviar el codi",
        "eu": "kontu honek ez du postarik kodea bidaltzeko",
        "gl": "esta conta non ten correo ao que enviar o código",
    },
    "adm_codigos_pronto": {
        "es": "demasiados códigos para esta cuenta en la última hora; inténtalo más tarde",
        "ca": "massa codis per a aquest compte en la darrera hora; intenta-ho més tard",
        "eu": "ordubetean kode gehiegi kontu honentzat; saiatu beranduago",
        "gl": "demasiados códigos para esta conta na última hora; inténtao máis tarde",
    },
    "adm_correo_no": {
        "es": "no se pudo enviar el correo: %s",
        "ca": "no s'ha pogut enviar el correu: %s",
        "eu": "ezin izan da posta bidali: %s",
        "gl": "non se puido enviar o correo: %s",
    },
    "adm_codigo_enviado": {
        "es": "código enviado; caduca en %d minutos",
        "ca": "codi enviat; caduca en %d minuts",
        "eu": "kodea bidali da; %d minututan iraungitzen da",
        "gl": "código enviado; caduca en %d minutos",
    },
    "cta_rol_mal": {
        "es": "rol no válido",
        "ca": "rol no vàlid",
        "eu": "rol baliogabea",
        "gl": "rol non válido",
    },
    "cta_estado_mal": {
        "es": "estado no válido",
        "ca": "estat no vàlid",
        "eu": "egoera baliogabea",
        "gl": "estado non válido",
    },
    "cta_ultimo_admin": {
        "es": "no puedes quitar el último administrador",
        "ca": "no pots treure l'últim administrador",
        "eu": "ezin duzu azken administratzailea kendu",
        "gl": "non podes quitar o último administrador",
    },
    "cta_borrar_admin": {
        "es": "no puedes borrar el último administrador",
        "ca": "no pots esborrar l'últim administrador",
        "eu": "ezin duzu azken administratzailea ezabatu",
        "gl": "non podes borrar o último administrador",
    },
    "opencode_caido": {
        "es": "la fuente está caída: ",
        "ca": "la font està caiguda: ",
        "eu": "iturria erorita dago: ",
        "gl": "a fonte está caída: ",
    },
    "opencode_sin": {
        "es": "no hay cliente de OpenCode",
        "ca": "no hi ha client d'OpenCode",
        "eu": "ez dago OpenCode bezerorik",
        "gl": "non hai cliente de OpenCode",
    },
    "opencode_no_json": {
        "es": "la respuesta de OpenCode no era JSON",
        "ca": "la resposta d'OpenCode no era JSON",
        "eu": "OpenCode-ren erantzuna ez zen JSON",
        "gl": "a resposta de OpenCode non era JSON",
    },
    "ia_sin_groq": {
        "es": "no hay clave de Groq (falta ia_groq.key)",
        "ca": "no hi ha clau de Groq (falta ia_groq.key)",
        "eu": "ez dago Groq giltzarik (ia_groq.key falta)",
        "gl": "non hai clave de Groq (falta ia_groq.key)",
    },
    "ia_proveedor_mal": {
        "es": "proveedor desconocido",
        "ca": "proveïdor desconegut",
        "eu": "hornitzaile ezezaguna",
        "gl": "provedor descoñecido",
    },
    "ia_dominio": {
        "es": "dominio de IA no permitido",
        "ca": "domini d'IA no permès",
        "eu": "onartzen ez den IA domeinua",
        "gl": "dominio de IA non permitido",
    },
    "ia_vacio": {
        "es": "respuesta vacía",
        "ca": "resposta buida",
        "eu": "erantzun hutsa",
        "gl": "resposta baleira",
    },
    "ia_http": {
        "es": "HTTP %s: %s",
        "ca": "HTTP %s: %s",
        "eu": "HTTP %s: %s",
        "gl": "HTTP %s: %s",
    },
    "aud_proy_audio_obl": {
        "es": "proyecto y audio son obligatorios",
        "ca": "el projecte i l'àudio són obligatoris",
        "eu": "proiektua eta audioa beharrezkoak dira",
        "gl": "proxecto e audio son obrigatorios",
    },
    "aud_sha": {
        "es": "sha256 inválido",
        "ca": "sha256 no vàlid",
        "eu": "sha256 baliogabea",
        "gl": "sha256 non válido",
    },
    "aud_formato": {
        "es": "formato no admitido",
        "ca": "format no admès",
        "eu": "onartzen ez den formatua",
        "gl": "formato non admitido",
    },
    "aud_no_tuyo": {
        "es": "el proyecto no pertenece a esta cuenta",
        "ca": "el projecte no pertany a aquest compte",
        "eu": "proiektua ez zaio kontu honi",
        "gl": "o proxecto non pertence a esta conta",
    },
    "aud_no_leer": {
        "es": "no se pudo leer el audio enviado",
        "ca": "no s'ha pogut llegir l'àudio enviat",
        "eu": "ezin izan da bidalitako audioa irakurri",
        "gl": "non se puido ler o audio enviado",
    },
    "aud_incompleto": {
        "es": "el audio llegó incompleto",
        "ca": "l'àudio ha arribat incomplet",
        "eu": "audioa osatu gabe heldu da",
        "gl": "o audio chegou incompleto",
    },
    "aud_firma": {
        "es": "la firma del audio no coincide",
        "ca": "la signatura de l'àudio no coincideix",
        "eu": "audioaren sinadura ez dator bat",
        "gl": "a firma do audio non coincide",
    },
    "aud_no_guardar": {
        "es": "no se pudo guardar el audio",
        "ca": "no s'ha pogut guardar l'àudio",
        "eu": "ezin izan da audioa gorde",
        "gl": "non se puido gardar o audio",
    },
    "aud_proy_oblig": {
        "es": "proyecto obligatorio",
        "ca": "el projecte és obligatori",
        "eu": "proiektua derrigorrezkoa da",
        "gl": "proxecto obrigatorio",
    },
    "aud_no_tuyo2": {
        "es": "el proyecto no pertenece a esta cuenta",
        "ca": "el projecte no pertany a aquest compte",
        "eu": "proiektua ez zaio kontu honi",
        "gl": "o proxecto non pertence a esta conta",
    },
    "aud_no_existe": {
        "es": "audio no encontrado",
        "ca": "àudio no trobat",
        "eu": "audioa ez da aurkitu",
        "gl": "audio non atopado",
    },
    "aud_no_disp": {
        "es": "el audio no está disponible",
        "ca": "l'àudio no està disponible",
        "eu": "audioa ez dago erabilgarri",
        "gl": "o audio non está dispoñible",
    },
    "aud_no_tuyo3": {
        "es": "el proyecto no pertenece a esta cuenta",
        "ca": "el projecte no pertany a aquest compte",
        "eu": "proiektua ez zaio kontu honi",
        "gl": "o proxecto non pertence a esta conta",
    },
    "aud_proy_audio2": {
        "es": "proyecto y audios son obligatorios",
        "ca": "el projecte i els audios són obligatoris",
        "eu": "proiektua eta audioak beharrezkoak dira",
        "gl": "proxecto e audios son obrigatorios",
    },
    "url_no_valida": {
        "es": "Eso no es una URL válida.",
        "ca": "Això no és una URL vàlida.",
        "eu": "Hori ez da baliozko URL bat.",
        "gl": "Iso non é un URL válido.",
    },
    "url_larga": {
        "es": "Esa URL es demasiado larga.",
        "ca": "Aquesta URL és massa llarga.",
        "eu": "URL hori luzeegia da.",
        "gl": "Ese URL é demasiado longo.",
    },
    "url_no_permitida": {
        "es": "Esa dirección no está entre las que se pueden importar.",
        "ca": "Aquesta adreça no és de les que es poden importar.",
        "eu": "Helbide hori ez da inportatu daitekeen bat.",
        "gl": "Ese enderezo non está entre os que se poden importar.",
    },
    "url_sin_url": {
        "es": "No hay ninguna URL.",
        "ca": "No hi ha cap URL.",
        "eu": "Ez dago URLrik.",
        "gl": "Non hai ningunha URL.",
    },
    "url_sin_url2": {
        "es": "No hay ninguna URL.",
        "ca": "No hi ha cap URL.",
        "eu": "Ez dago URLrik.",
        "gl": "Non hai ningunha URL.",
    },
    "url_sin_ytdlp": {
        "es": "El servidor no tiene yt-dlp instalado, así que no puede obtener el audio de esa página.",
        "ca": "El servidor no té yt-dlp instal·lat, així que no pot obtenir l'àudio d'aquesta pàgina.",
        "eu": "Zerbitzariak ez du yt-dlp instalatuta; ezin du orri horren audioa lortu.",
        "gl": "O servidor non ten yt-dlp instalado, así que non pode obter o audio desa páxina.",
    },
    "url_sin_info": {
        "es": "La plataforma no ha dado información de ese enlace.",
        "ca": "La plataforma no ha donat informació d'aquest enllaç.",
        "eu": "Plataformak ez du esteka horren informaziorik eman.",
        "gl": "A plataforma non deu información dese enlace.",
    },
    "url_sin_titulo": {
        "es": "%s ha respondido, pero no ha facilitado el título de este enlace: sin título no se puede buscar una coincidencia.",
        "ca": "%s ha respost, però no ha facilitat el títol d'aquest enllaç: sense títol no es pot buscar una coincidència.",
        "eu": "%s-k erantzun du, baina ez du esteka honen izenbururik eman: izenbururik gabe ezin da bat datorren bilatu.",
        "gl": "%s respondeu, pero non facilitou o título des enlace: sen título non se pode buscar unha coincidencia.",
    },
    "url_trabajo_no_tuyo": {
        "es": "Ese trabajo no existe o no es tuyo.",
        "ca": "Aquest treball no existeix o no és teu.",
        "eu": "L Lan hori ez da existitzen edo zurea ez da.",
        "gl": "Ese traballo non existe ou non é teu.",
    },
    "url_trabajo_no": {
        "es": "Ese trabajo ya no existe.",
        "ca": "Aquest treball ja no existeix.",
        "eu": "Lan hori dagoeneko ez da existitzen.",
        "gl": "Ese traballo xa non existe.",
    },
    "url_audio_antes": {
        "es": "Ese audio ya se recogió antes.",
        "ca": "Aquest àudio ja es va recollir abans.",
        "eu": "Audio hori lehenago jaso da.",
        "gl": "Ese audio xa se recollu antes.",
    },
    "url_archivo_no": {
        "es": "El archivo ya no está.",
        "ca": "El fitxer ja no hi és.",
        "eu": "Fitxategia dagoeneko ez dago.",
        "gl": "O ficheiro xa non está.",
    },
    "pro_email": {
        "es": "email no válido",
        "ca": "correu no vàlid",
        "eu": "posta baliogabea",
        "gl": "correo non válido",
    },
    "pro_privacidad": {
        "es": "debes aceptar la política de privacidad",
        "ca": "has d'acceptar la política de privacitat",
        "eu": "pribatutasun-politika onartu behar duzu",
        "gl": "debes aceptar a política de privacidade",
    },
    "pro_ya": {
        "es": "ya existe una solicitud con ese email",
        "ca": "ja hi ha una sol·licitud amb aquest correu",
        "eu": "posta horrekin eskaera bat dago dagoeneko",
        "gl": "xa existe unha solicitude con ese correo",
    },
    "clave_sin": {
        "es": "falta clave o dispositivo",
        "ca": "falta la clau o el dispositiu",
        "eu": "giltza edo gailua falta da",
        "gl": "falta a clave ou dispositivo",
    },
    "clave_no_valida": {
        "es": "clave no válida o no pagada",
        "ca": "clau no vàlida o no pagada",
        "eu": "giltza baliogabea edo ordaindu gabea",
        "gl": "clave non válida ou non pagada",
    },
    "clave_no_valida2": {
        "es": "clave no válida",
        "ca": "clau no vàlida",
        "eu": "giltza baliogabea",
        "gl": "clave non válida",
    },
    "clave_otro_disp": {
        "es": "otro dispositivo",
        "ca": "un altre dispositiu",
        "eu": "beste gailu bat",
        "gl": "outro dispositivo",
    },
    "clave_no_encontrado": {
        "es": "no encontrado",
        "ca": "no trobat",
        "eu": "ez da aurkitu",
        "gl": "non atopado",
    },
    "clave_metodo": {
        "es": "metodo no permitido",
        "ca": "mètode no permès",
        "eu": "ez duzearen metodoa",
        "gl": "método non permitido",
    },
    "clave_ruta": {
        "es": "ruta desconocida",
        "ca": "ruta desconeguda",
        "eu": "bide ezezaguna",
        "gl": "ruta descoñecida",
    },
    "crear_ya": {
        "es": "ya existe un usuario",
        "ca": "ja hi ha un usuari",
        "eu": "dagoeneko erabiltzaile bat dago",
        "gl": "xa existe un usuario",
    },
    "clave_actual_mal": {
        "es": "la clave actual no es correcta",
        "ca": "la clau actual no és correcta",
        "eu": "uneko giltza ez da zuzena",
        "gl": "a clave actual non é correcta",
    },
    "clave_nueva_corta": {
        "es": "la nueva clave necesita 8+ caracteres",
        "ca": "la nova clau necessita 8+ caràcters",
        "eu": "giltza berriak 8+ karaktere behar ditu",
        "gl": "a nova clave necesita 8+ caracteres",
    },
    "ia_solo_admin": {
        "es": "el uso de IA es solo del administrador",
        "ca": "l'ús de la IA és només de l'administrador",
        "eu": "IAren erabilera administratzailearena da soilik",
        "gl": "o uso da IA é só do administrador",
    },
    "computo_wav": {
        "es": "el cuerpo debe ser un WAV (Content-Type: audio/wav)",
        "ca": "el cos ha de ser un WAV (Content-Type: audio/wav)",
        "eu": "gorputzak WAV bat izan behar du (Content-Type: audio/wav)",
        "gl": "o corpo debe ser un WAV (Content-Type: audio/wav)",
    },
    "computo_sin_audio": {
        "es": "falta el audio: manda el WAV en el cuerpo",
        "ca": "falta l'àudio: envia el WAV al cos",
        "eu": "audioa falta da: bidali WAV gorputzean",
        "gl": "falta o audio: manda o WAV no corpo",
    },
    "computo_grande": {
        "es": "audio demasiado grande (máx. %d MB)",
        "ca": "àudio massa gran (màx. %d MB)",
        "eu": "audioa handiegia da (gehienez %d MB)",
        "gl": "audio demasiado grande (máx. %d MB)",
    },
    "id_no_disp": {
        "es": "El identificador no está disponible.",
        "ca": "L'identificador no està disponible.",
        "eu": "Identifikatzailea ez dago erabilgarri.",
        "gl": "O identificador non está dispoñible.",
    },
    "id_no_reconoce": {
        "es": "No reconozco esa dirección.",
        "ca": "No reconec aquesta adreça.",
        "eu": "Ez dut helbide hori ezagutzen.",
        "gl": "Non recoñezo ese enderezo.",
    },
    "login_clave_mal": {
        "es": "Usuario o clave incorrectos.",
        "ca": "Usuari o clau incorrectes.",
        "eu": "Erabiltzailea edo pasahitza okerrak.",
        "gl": "Usuario ou contrasinal incorrectos.",
    },
    "login_intentos": {
        "es": "Demasiados intentos: espera 2 minutos.",
        "ca": "Massa intents: espera 2 minuts.",
        "eu": "Saiakera gehiegi: itxaron 2 minutu.",
        "gl": "Demasiados intentos: agarda 2 minutos.",
    },
    "login_clave_admin": {
        "es": "Usa la contraseña del administrador.",
        "ca": "Fes servir la contrasenya de l'administrador.",
        "eu": "Erabili administratzailearen pasahitza.",
        "gl": "Usa o contrasinal do administrador.",
    },
    "login_pro_mal": {
        "es": "Clave Pro no válida o revocada.",
        "ca": "Clau Pro no vàlida o revocada.",
        "eu": "Pro giltza baliogabea edo ezeztatua.",
        "gl": "Clave Pro non válida ou revocada.",
    },
    "login_crear_mal": {
        "es": "Usuario no vacío y clave de 8 caracteres o más.",
        "ca": "Usuari no buit i clau de 8 caràcters o més.",
        "eu": "Erabiltzailea ez hutsa eta 8 karaktereko giltza edo gehiago.",
        "gl": "Usuario non baleiro e clave de 8 caracteres ou máis.",
    },
    "login_free_caducada": {
        "es": "tu prueba gratuita ha caducado; habla con la administración",
        "ca": "la teva prova gratuïta ha caducat; parla amb l'administració",
        "eu": "zure proba doakoa iraungi da; hitz egin administraziorekin",
        "gl": "a túa proba gratuíta caducou; fala coa administración",
    },
    "login_acceso_no": {
        "es": "ese acceso no está disponible",
        "ca": "aquest accés no està disponible",
        "eu": "sarbide hori ez dago erabilgarri",
        "gl": "ese acceso non está dispoñible",
    },
    "login_bloqueada": {
        "es": "esta cuenta está bloqueada; habla con la administración",
        "ca": "aquest compte està bloquejat; parla amb l'administració",
        "eu": "kontu hau blokeatuta dago; hitz egin administraziorekin",
        "gl": "esta conta está bloqueada; fala coa administración",
    },
    "login_free_token": {
        "es": "la prueba gratuita requiere un token de acceso válido",
        "ca": "la prova gratuïta requereix un token d'accés vàlid",
        "eu": "proba doakoak baliozko sarbide-tokena behar du",
        "gl": "a proba gratuíta require un token de acceso válido",
    },
    "bib_drive_pagina": {
        "es": "Drive ha devuelto una página en lugar del audio: puede pedir permiso o confirmación. Si tienes acceso, descárgalo desde el catálogo.",
        "ca": "Drive ha tornat una pàgina en lloc de l'àudio: pot demanar permís o confirmació. Si tens accés, descarrega'l des del catàleg.",
        "eu": "Drive-ek web orri bat itzuli du audioaren ordez: baimena edo berrespena eskain dezake. Sarbidea baduzu, deskargatu katalogotik.",
        "gl": "Drive devolveu unha páxina en lugar do audio: pode pedir permiso ou confirmación. Se tes acceso, descárgao desde o catálogo.",
    },
    "bib_catalogo_grande": {
        "es": "El catálogo es demasiado grande.",
        "ca": "El catàleg és massa gran.",
        "eu": "Katalogoa handiegia da.",
        "gl": "O catálogo é demasiado grande.",
    },
    "bib_url_es_audio": {
        "es": "Esa dirección es un archivo de audio, no un catálogo.",
        "ca": "Aquesta adreça és un fitxer d'àudio, no un catàleg.",
        "eu": "Helbide hori audio-fitxategi bat da, ez katalogo bat.",
        "gl": "Ese enderezo é un ficheiro de audio, non un catálogo.",
    },
    "bib_fuente_no_config": {
        "es": "Esa fuente no está configurada.",
        "ca": "Aquesta font no està configurada.",
        "eu": "Iturri hori ez dago konfiguratuta.",
        "gl": "Esa fonte non está configurada.",
    },
    "bib_fuente_sin_url": {
        "es": "Esa fuente no tiene URL.",
        "ca": "Aquesta font no té URL.",
        "eu": "Iturri horrek ez du URLrik.",
        "gl": "Esa fonte non ten URL.",
    },
    "bib_pieza_no_autorizada": {
        "es": "Esa pieza no pertenece al catálogo autorizado de la fuente.",
        "ca": "Aquesta peça no pertany al catàleg autoritzat de la font.",
        "eu": "Pieza hori ez dagio iturriaren baimendutako katalogoan.",
        "gl": "Esa peza non pertence ao catálogo autorizado da fonte.",
    },
    "bib_pieza_sin_id": {
        "es": "Esa pieza no tiene un identificador válido.",
        "ca": "Aquesta peça no té un identificador vàlid.",
        "eu": "Pieza horrek ez du baliozko identifikatzailerik.",
        "gl": "Esa peza non ten un identificador válido.",
    },
    "bib_dominio_no_permitido": {
        "es": "Ese dominio no está permitido para la biblioteca.",
        "ca": "Aquest domini no està permès per a la biblioteca.",
        "eu": "Domeinu hori ez da liburutegian onartzen.",
        "gl": "Ese dominio non está permitido para a biblioteca.",
    },
    "bib_fuente_sin_audio": {
        "es": "Esta fuente no da el audio para analizarlo aquí.",
        "ca": "Aquesta font no dóna l'àudio per analitzar-lo aquí.",
        "eu": "Iturri honek ez du ematen hemen analisa dezakeen audioa.",
        "gl": "Esta fonte non dá o audio para analizalo aquí.",
    },
    "bib_archivo_vacio": {
        "es": "La fuente ha devuelto el archivo vacío.",
        "ca": "La font ha tornat el fitxer buit.",
        "eu": "Iturriak fitxategi hutsa itzuli du.",
        "gl": "A fonte devolveu o ficheiro baleiro.",
    },
    "bib_pagina_no_audio": {
        "es": "La fuente ha devuelto una página, no un archivo de audio.",
        "ca": "La font ha tornat una pàgina, no un fitxer d'àudio.",
        "eu": "Iturriak web orri bat itzuli du, ez audio-fitxategi bat.",
        "gl": "A fonte devolveu unha páxina, non un ficheiro de audio.",
    },
    "bib_http": {
        "es": "La fuente no ha servido el audio (HTTP %s).",
        "ca": "La font no ha servit l'àudio (HTTP %s).",
        "eu": "Iturriak ez du audioa zerbitzu (HTTP %s).",
        "gl": "A fonte non serviu o audio (HTTP %s).",
    },
    "bib_no_es_audio": {
        "es": "Lo que ha llegado de la fuente no es un archivo de audio.",
        "ca": "El que ha arribat de la font no és un fitxer d'àudio.",
        "eu": "Iturritik datorrenak ez dira audio-fitxategi bat.",
        "gl": "O que chegou da fonte non é un ficheiro de audio.",
    },
    "bib_drive_no_confirmado": {
        "es": "No se ha podido confirmar la descarga de Drive.",
        "ca": "No s'ha pogut confirmar la descàrrega de Drive.",
        "eu": "Ezin izan da Drive-ren deskarga berretsi.",
        "gl": "Non se puido confirmar a descarga de Drive.",
    },
    "bib_no_traer_audio": {
        "es": "No se ha podido traer el audio de la fuente.",
        "ca": "No s'ha pogut portar l'àudio de la font.",
        "eu": "Ezin izan da iturriaren audioa ekarri.",
        "gl": "Non se puido traer o audio de outra fonte.",
    },
    "admin_accion_no_valida": {
        "es": "accion no valida",
        "ca": "acció no vàlida",
        "eu": "ekintza baliogabea",
        "gl": "acción non válida",
    },
    "cuenta_no_encontrada": {
        "es": "cuenta no encontrada",
        "ca": "compte no trobat",
        "eu": "kontua ez da aurkitu",
        "gl": "conta non atopada",
    },
    "temp_id_anio": {
        "es": "el id debe ser el año (4 dígitos)",
        "ca": "la id ha de ser l'any (4 dígits)",
        "eu": "id-a urtea izan behar da (4 digitu)",
        "gl": "o id debe ser o ano (4 díxitos)",
    },
    "proy_necesita_id": {
        "es": "el proyecto necesita id",
        "ca": "el projecte necessita id",
        "eu": "proiektuak id-a behar du",
        "gl": "o proxecto necesita id",
    },
    "proy_tamano_max": {
        "es": "el proyecto supera el tamaño máximo (%d MB)",
        "ca": "el projecte supera la mida màxima (%d MB)",
        "eu": "proiektuak gehienezko tamaina (%d MB) gainditzen du",
        "gl": "o proxecto supera o tamaño máximo (%d MB)",
    },
    "subir_sin_consentimiento": {
        "es": "falta el consentimiento explícito",
        "ca": "falta el consentiment explícit",
        "eu": "baimen esplikitua falta da",
        "gl": "falta o consentimento explícito",
    },
    "ia_sin_prompt": {
        "es": "falta prompt",
        "ca": "falta el prompt",
        "eu": "prompta falta da",
        "gl": "falta o prompt",
    },
    "admin_gestion_no_disponible": {
        "es": "gestión no disponible",
        "ca": "gestió no disponible",
        "eu": "kudeaketa ez dago erabilgarri",
        "gl": "xestión non dispoñible",
    },
    "proy_limite_guardados": {
        "es": "has llegado a %d proyectos guardados; borra alguno para seguir",
        "ca": "has arribat a %d projectes guardats; esborra'n algun per continuar",
        "eu": "%d proiektu gordetara iritsi zara; ezabatu bat jarraitzeko",
        "gl": "chegaches a %d proxectos gardados; borra algún para seguir",
    },
    "flm_sin_prueba": {
        "es": "instalación sin prueba general",
        "ca": "instal·lació sense prova general",
        "eu": "instalazioa proba orokorrik gabe",
        "gl": "instalación sen proba xeral",
    },
    "cuenta_metodo_no_reconocido": {
        "es": "método no reconocido",
        "ca": "mètode no reconegut",
        "eu": "ezagutzen ez den metodo",
        "gl": "método non recoñecido",
    },
    "proy_no_existe": {
        "es": "no hay ningún proyecto con ese id",
        "ca": "no hi ha cap projecte amb aquesta id",
        "eu": "ez dago proiekturik id horrekin",
        "gl": "non hai ningún proxecto con ese id",
    },
    "cuenta_ultimo_metodo": {
        "es": "no puedes quitarte el último método de acceso: la cuenta se quedaría sin forma de entrar",
        "ca": "no pots treure't l'últim mètode d'accés: el compte es quedaria sense forma d'entrar",
        "eu": "ezin duzu sarbideko azken metodoa kendu: kontua sartzeko modurik gabe geratuko litzateke",
        "gl": "non podes quitarche o último método de acceso: a conta quedaría sen forma de entrar",
    },
    "proy_operacion": {
        "es": "operación no conocida: usa SAVE, LIST, LOAD o DELETE",
        "ca": "operació no coneguda: fes servir SAVE, LIST, LOAD o DELETE",
        "eu": "ezagutzen ez den eragiketa: erabili SAVE, LIST, LOAD edo DELETE",
        "gl": "operación non coñecida: usa SAVE, LIST, LOAD ou DELETE",
    },
    "ia_proveedor_desconocido": {
        "es": "proveedor desconocido (auto|opencode|freellmapi|groq|vireonix|nvidia|runcomputer|freeinference)",
        "ca": "proveïdor desconegut (auto|opencode|freellmapi|groq|vireonix|nvidia|runcomputer|freeinference)",
        "eu": "hornitzaile ezezaguna (auto|opencode|freellmapi|groq|vireonix|nvidia|runcomputer|freeinference)",
        "gl": "provedor descoñecido (auto|opencode|freellmapi|groq|vireonix|nvidia|runcomputer|freeinference)",
    },
    "subir_proyecto_grande": {
        "es": "proyecto demasiado grande",
        "ca": "projecte massa gran",
        "eu": "proiektu handiegia",
        "gl": "proxecto demasiado grande",
    },
    "proy_no_valido": {
        "es": "proyecto no válido",
        "ca": "projecte no vàlid",
        "eu": "proiektu baliogabea",
        "gl": "proxecto non válido",
    },
    "sin_sesion": {
        "es": "sesión no válida",
        "ca": "la sessió no és vàlida",
        "eu": "saioa ez da baliozkoa",
        "gl": "sesión non válida",
    },
    "sesion_requerida": {
        "es": "sesión requerida",
        "ca": "cal una sessió",
        "eu": "saioa behar da",
        "gl": "sesión requirida",
    },
    "solo_admin": {
        "es": "solo administrador",
        "ca": "només per a l'administrador",
        "eu": "administratzaileak baino ez",
        "gl": "só administrador",
    },
    "flm_prueba_en_curso": {
        "es": "ya hay una prueba en curso",
        "ca": "ja hi ha una prova en curs",
        "eu": "dagoeneko proba bat martxan dago",
        "gl": "xa hai unha proba en curso",
    },
}


def _msg(clave, cabeceras=None, *args):
    """Un mensaje del generador de audio, en el idioma de quien mira.

    Con las cabeceras de la petición se usa su idioma (cookie del selector
    primero, Accept-Language después); sin ellas, el español, que es el que
    conviene para el registro del administrador."""
    idioma = _idioma_navegador(cabeceras)
    planta = (MSG_API.get(clave) or {}).get(idioma)
    if planta is None:
        planta = (MSG_API.get(clave) or {}).get("es", clave)
    return (planta % args) if args else planta


IA_AUDIO_BYTES_MAX = 60 * 1024 * 1024  # techo por si el proveedor se desmadra
ARCHIVO_BIBLIOTECA = _d("biblioteca_fuentes.json")
# Tope de la respuesta del catálogo. Un catálogo son nombres e identificadores:
# con 2 MB hay espacio para cientos de miles de piezas. Si una fuente contesta
# con más, es que no es un catálogo.
MAX_BIBLIOTECA = 2 * 1024 * 1024
# Tope del AUDIO que se envía al navegador para que lo analice el dispositivo de
# la persona. Es un tope deliberadamente bajo: la Raspberry comparte CPU y RAM
# con Home Assistant y aquí solo se hace de recadero (nada de decodificar ni de
# analizar). 24 MB cubren con holgura un tema largo en MP3 de calidad normal, y
# ese búfer es pasajero: no se escribe en disco en ningún momento.
MAX_AUDIO_BIBLIOTECA = 24 * 1024 * 1024
# Tope del audio que devuelve `/api/importar-url`. Es más alto que el de la
# biblioteca porque aquí el archivo lo DECODIFICA el navegador para poder
# analizarlo, y una canción completa en AAC cabe de sobra en 64 MB. Por encima
# de esto el vídeo es unaいだ horas, que no es una canción: se corta con un
# mensaje claro en vez de fillsar la memoria de la Raspberry.
MAX_AUDIO_IMPORTAR = 64 * 1024 * 1024
# Tope del VÍDEO completo: un vídeo musical a 720p ronda los 70-90 MB,
# y el tope de audio (64 MB) se quedaba corto para la incidencia real
# (Let It Be, 73 MB). El audio conserva SU tope intacto.
MAX_VIDEO_IMPORTAR = 256 * 1024 * 1024
# Minutos máximos de vídeo que se aceptan. Coincide con el tope de tamaño en la
# práctica: 10 minutos de audio AAC de YouTube andan por los 10 MB.
MAX_MINUTOS_IMPORTAR = 30

# ---------- registro de importaciones en curso ----------
# Un "trabajo" es una descarga ya empezada. Se guarda en memoria con su estado
# y su porcentaje REAL (lo que dice yt-dlp, no una barra deonteñación), para que
# el navegador pueda preguntar cómo va sin tener que mantener abierta la petición
# de descarga: en un vídeo de varios minutos eso sería esperar minutos sin saber
# nada. El audio espera en disco, en un directorio temporal, hasta que el
# navegador lo recoge; luego se borra solo.
_JOBS_IMPORTAR = {}
_JOBS_LOCK = threading.Lock()
# Cuánto se guarda un trabajo ya terminado antes de retirarlo. Tres minutos dan
# de sobra para que el navegador recoja el audio y se lo lleve; después, solo.
_JOB_TTL_SEG = 180
# Un trabajo «descargando» sin latido durante este tiempo está abandonado:
# su hilo murió. Es mayor que el TTL normal porque una descarga larga puede
# pasar un rato sin informar (por ejemplo, mientras yt-dlp une vídeo y audio
# con ffmpeg), y eso no es estar abandonado.
_JOB_ABANDONADO_SEG = 900


def _temporales_limpiar():
    """Borra los temporales de importación que se quedaron en disco.

    Si el servidor o el contenedor se paran en mitad de una descarga, el
    directorio temporal de ese trabajo se queda en /tmp y ya nadie lo reclama:
    nadie. Los trabajos en memoria los barre `_jobs_limpiar`, pero eso solo
    existe mientras el proceso vive; al rearrancar no queda ninguno y esos
    directorios se quedaban para siempre ocupando sitio.

    Solo se tocan los del importador (prefijo propio) y solo los más viejos
    que el TTL, igual que los trabajos: si algo lleva ese nombre y está
    reciente, no es asunto nuestro.
    """
    import glob as _glob
    import tempfile as _tf

    try:
        base = _tf.gettempdir()
    except Exception:
        return
    ahora = time.time()
    for ruta in glob.glob(os.path.join(base, "mds_import_*")):
        try:
            if not os.path.isdir(ruta):
                continue
            if ahora - os.path.getmtime(ruta) < _JOB_TTL_SEG:
                continue
            shutil.rmtree(ruta, ignore_errors=True)
        except Exception:
            # Un temporal que no se puede borrar no debe impedir arrancar.
            continue


def _importar_error_tecnico(url, exc, trabajo_id=None):
    """Detalle TÉCNICO de un fallo de descarga, para no adivinar la próxima vez.

    Se guarda en el trabajo (`error_tecnico`), **nunca** se enseña en la
    interfaz: lleva la clase del error y el mensaje recortado. Sin credenciales
    ni datos del proveedor. Devuelve el texto, por si el llamador quiere
    anotarlo por su cuenta.

    Existía la llamada y no la función: el primer error de red de verdad
    (conexión cortada, motor caído) provocaba un `NameError` que se comía la
    reanudación, así que la descarga nunca se reanudaba.
    """
    texto = "%s: %s" % (type(exc).__name__, str(exc)[:200])
    if trabajo_id:
        with _JOBS_LOCK:
            j = _JOBS_IMPORTAR.get(trabajo_id)
            if j:
                j["error_tecnico"] = texto
    return texto


def _jobs_limpiar():
    """Retira los trabajos que ya no valen para nada, y su temporal.

    Dos familias, y las dos se llevan su directorio:

    · los **acabados** (listo / error / cancelado) hace más del TTL: ya ha
      dado tiempo a recoger el audio;
    · los **abandonados**: los que siguen en «descargando» pero cuyo hilo ya
      no da señales de vida desde hace demasiado. Su worker murió sin dejar el
      trabajo en su estado final (una excepción que se escapó, un corte del
      contenedor), y sin esto se quedaban en «descargando» para siempre
      ocupando memoria y su temporal en disco.

    El criterio para los abandonados es el **latido**, no la fecha de
    creación: una descarga larga sigue viva mientras va informando del
    progreso, así que no se toca. Solo cae la que lleva callada más que el
    TTL de abandono.
    """
    ahora = time.time()
    with _JOBS_LOCK:
        caducados = []
        for k, j in _JOBS_IMPORTAR.items():
            if j.get("estado") == "descargando":
                callado = ahora - max(j.get("latido", 0) or 0, j.get("creado", 0) or 0)
                if callado > _JOB_ABANDONADO_SEG:
                    caducados.append(k)
            elif ahora - j.get("creado", ahora) > _JOB_TTL_SEG:
                caducados.append(k)
        for k in caducados:
            j = _JOBS_IMPORTAR.pop(k, None)
            if j and j.get("dir"):
                shutil.rmtree(j["dir"], ignore_errors=True)


class ErrorImportar(Exception):
    """Fallo controlado al importar.

    El mensaje va al navegador tal cual, ya escrito en el idioma de la
    interfaz. Se usa para los topes (duración, tamaño) y para lo que decidimos
    nosotros; lo que llega de yt-dlp se traduce con `_error_importar`.
    """


def _error_importar(e, para_video=False):
    """Traduce un fallo de yt-dlp a algo que se pueda enseñar a una persona.

    Los errores de yt-dlp vienen en inglés y a veces con veinte líneas de
    contexto técnico que no le dicen nada a un profesor. Aquí se queda con lo
    esencial y se dice en el idioma de la interfaz.

    `para_video` cambia los mensajes que hablan de audio cuando la petición era
    de vídeo: el mismo error inglés tiene lectura distinta según lo que se
    pedía, y confundirlos es lo que hizo decir «no se ha podido sacar ningún
    audio» a un fallo de vídeo.
    """
    if isinstance(e, ErrorImportar):
        return str(e)
    bajo = str(e).lower()
    # Se busca por trozos SUELTOS, no por frases enteras. Los mensajes de
    # yt-dlp cambian de una versión a otra y no siempre en el mismo orden
    # ("This video is unavailable" y "Video unavailable" son el mismo fallo),
    # así que atarse a la frase exacta hacía que casi todo acabara en el
    # mensaje genérico.
    if "private" in bajo and "video" in bajo:
        return "Ese vídeo es privado: no se puede abrir."
    if (
        "unavailable" in bajo
        or "has been removed" in bajo
        or "does not exist" in bajo
        or "no longer available" in bajo
    ):
        if "video" in bajo or "vídeo" in bajo:
            return (
                "Ese vídeo ya no está disponible. Puede que se haya borrado "
                "o que la dirección sea incorrecta."
            )
        return "Esa página ya no está disponible."
    if (
        "confirm your age" in bajo
        or "age-restricted" in bajo
        or "age restricted" in bajo
    ):
        return "Ese vídeo está restringido por edad."
    if "not available in your country" in bajo or "geo" in bajo and "restrict" in bajo:
        return "Ese vídeo no está disponible en este país."
    if (
        "ip address is blocked" in bajo
        or "ip address is banned" in bajo
        or "blocked from accessing" in bajo
        or "rate limit" in bajo
    ):
        return (
            "Esa red social está bloqueando la dirección IP de este "
            "servidor, así que no se puede leer la publicación desde "
            "aquí. Prueba con otro enlace."
        )
    if (
        "logged-in" in bajo
        or "log in" in bajo
        or "sign in" in bajo
        or "cookies" in bajo
        or "login required" in bajo
    ):
        return (
            "La plataforma pide iniciar sesión para ver ese contenido. "
            "Desde aquí no se puede, así que prueba con otro enlace."
        )
    if "unsupported url" in bajo or "no suitable extractor" in bajo:
        return "Esa página no es de las que esta herramienta sabe leer."
    if "404" in bajo or "not found" in bajo:
        return "No se encuentra ese vídeo. Comprueba que la dirección sea correcta."
    if "timed out" in bajo or "timeout" in bajo:
        return "Se agotó el tiempo esperando a la plataforma. Prueba otra vez."
    if (
        "requested format" in bajo
        or "no video formats" in bajo
        or "unable to extract" in bajo
        or "no formats found" in bajo
    ):
        if para_video:
            return (
                "Esa página no ofrece ningún formato de vídeo que se pueda "
                "bajar. Lo que hay no se puede usar como vídeo con sonido."
            )
        return "De esa página no se ha podido sacar ningún audio."
    if "drm" in bajo or "protected" in bajo:
        return "Ese vídeo está protegido y no se puede leer."
    # Vídeo: la imagen y el sonido llevan por separado y hace falta unirlos.
    # Sin FFmpeg no se puede, y eso hay que decirlo en español y sin llaves,
    # que es justo lo que el usuario no estaba viendo.
    if "ffmpeg is not installed" in bajo or "merging of multiple formats" in bajo:
        return (
            "Para bajar el vídeo hay que unir la imagen y el sonido, y este "
            "servidor no tiene FFmpeg. El audio sí se puede bajar sin problema."
        )
    if "403" in bajo or "forbidden" in bajo:
        return "La plataforma no ha dejado descargar ese vídeo."
    return "No se ha podido obtener el audio de esa página."


# Solo se sirve audio desde Drive. La biblioteca de Catálogos admite también
# `localhost` (es donde vive el catálogo de pruebas), pero de un catálogo local
# no se pide nunca un MP3: se añade desde el dispositivo, como siempre.
# Google Drive redirige la descarga real a drive.usercontent.google.com.
HOSTS_AUDIO = set(HOSTS_BIBLIOTECA) | {"drive.usercontent.google.com"}

# Dominios que el importador de URL puede ofrecer a yt-dlp.
#
# Solo hay dominios, escritos aquí, nunca los elige quien llama. Y al revés que
# en `/api/proxy`: esto NO es una puerta trasera para descargar de cualquier
# sitio, porque quien llama no elige la dirección —la pega una persona y se
# comprueba contra esta lista—. Es una lista corta y revisada, que además
# cubre lo que hace falta para no abrir la puerta a la red interna:
#
#   - `localhost`, `127.0.0.1`, `::1` y `.local` quedan FUERA por construção:
#     no están en la lista y `_host_permitido_importador` los rechaza antes de
#     empezar. Sin ellos no hay forma de alcanzar un servicio de la casa.
#   - Las IP literales (10.x, 192.168.x, 169.254.x…) tampoco están, así que
#     quedan fuera por el mismo motivo.
#
# `youtube.com` y `youtu.be` cubren las dos formas normales de copiar un
# enlace de YouTube (vídeo completo y enlace corto). Los subdominios valen por
# el prefijo: `m.youtube.com`, `music.youtube.com` y `www.youtube.com` entran
# sin tener que escribir cada uno.
HOSTS_IMPORTAR = {
    "youtube.com",
    "youtu.be",
    "vimeo.com",
    "soundcloud.com",
    "bandcamp.com",
    "archive.org",
    # TikTok e Instagram: el motor los intenta con yt-dlp. Si la plataforma
    # exige iniciar sesión o bloquea la dirección, el trabajo acaba en
    # error con el motivo real: no se elude ninguna protección de acceso.
    "tiktok.com",
    "instagram.com",
    "instagr.am",
}


def _ip_privada(host):
    """¿`host` es una dirección de esta red interna?

    Sirve para que un nombre válido no se convierta en un atajo hacia la red de
    casa: una fuente que respondiera con una redirección a `192.168.x.x` o a la
    dirección de metadatos del proveedor tendría el servidor leyendo páginas
    internas que nadie ha pedido.

    El caso `::1` (loopback IPv6) estaba en la lista blanca de la biblioteca
    como `"[::1]"`, así que sin mirarlo aquí una redirección a `[::1]` se
    habría colado por el lado del IPv6: por eso se quita el corchete y se
    comprueba aparte, junto con las direcciones locales de IPv6.
    """
    h = (host or "").strip().strip("[]").lower()
    if not h:
        return True
    if h in ("localhost", "localhost.localdomain") or h.endswith(".local"):
        return True
    if ":" in h:
        # IPv6. Loopback (::1), enlace-local (fe80::/10) y única-local
        # (fc00::/7, las que se parecen a las 192.168.x.x de IPv4).
        if h == "::1" or h == "0:0:0:0:0:0:0:1":
            return True
        if h.startswith(("fe8", "fe9", "fea", "feb")):
            return True
        if h.startswith(("fc", "fd")):
            return True
        return False
    partes = h.split(".")
    if len(partes) == 4 and all(p.isdigit() and 0 <= int(p) <= 255 for p in partes):
        a, b = int(partes[0]), int(partes[1])
        if a == 127 or a == 10 or a == 0:
            return True
        if a == 172 and 16 <= b <= 31:
            return True
        if a == 192 and b == 168:
            return True
        if a == 169 and b == 254:  # metadatos del proveedor de la nube
            return True
    return False


def _host_resuelve_a_red_interna(h):
    """¿El nombre `h` resuelve a una dirección de la red interna?

    La lista de hosts admitidos dice QUÉ nombres valen, pero no DÓNDE apuntan:
    un nombre público que resolviera a una dirección de casa convertiría el
    importador en una puerta a los servicios de la red interna. La biblioteca
    ya se protegía de esto con `_ip_privada` sobre el destino real; el
    importador no lo hacía, así que se comprueba aquí el nombre que se le
    entrega al motor.

    Si no se puede resolver, NO se bloquea: un fallo de DNS no es un host
    peligroso, y el error llegará igualmente cuando yt-dlp intente hablar con
    él. Bloquear aquí solo ocultaría el fallo real.
    """
    import socket as _socket

    try:
        infos = _socket.getaddrinfo(h, None)
    except Exception:
        return False
    for info in infos:
        ip = (info[4] or [None])[0]
        if ip and _ip_privada(ip):
            return True
    return False


class _RedirAcotada(urllib.request.HTTPRedirectHandler):
    """Redirecciones que NO se salen de la lista de destinos permitidos.

    `urllib` sigue las redirecciones por su cuenta y, al hacerlo, NO vuelve a
    mirar la lista de dominios: solo se comprobaba la URL de partida. Con eso,
    una fuente que contestara con un «ve a otra parte» podría llevar al servidor a
    leer cualquier sitio de Internet, o un ordenador de la red de casa. Aquí
    cada salto se vuelve a validar, y si el destino no está permitido se corta.

    Se permiten subdominios de los dominios permitidos (p.ej. doc-*.docs.google.com
    es subdominio de docs.google.com), porque Google Drive redirige las descargas
    a subdominios como doc-*.docs.google.com o drive.usercontent.google.com.

    No es una precaución añadida a lo de la biblioteca: es una corrección
    localizada de un agujero que `_descargar` tenía y que este endpoint, al
    devolver bytes en vez de texto, podía ampliar.
    """

    def __init__(self, hosts):
        self._hosts = set(hosts)

    def _es_subdominio_permitido(self, host):
        """Verifica si host es un subdominio de algún host permitido."""
        if host in self._hosts:
            return True
        for permitido in self._hosts:
            if host.endswith("." + permitido):
                return True
        return False

    def redirect_request(self, req, fp, code, msg, headers, newurl):
        destino = (urllib.parse.urlparse(newurl).hostname or "").lower()
        if not self._es_subdominio_permitido(destino) or _ip_privada(destino):
            raise urllib.error.HTTPError(
                newurl, code, "redirección a un destino no permitido", headers, fp
            )
        return super().redirect_request(req, fp, code, msg, headers, newurl)


def _host_propio(host):
    """El dominio de esta misma instalación (para un manifiesto propio)."""
    if not host:
        return False
    if host in ("localhost", "127.0.0.1", "[::1]"):
        return True
    dominio = config_leer().get("url_publica") or ""
    if not dominio:
        return False
    return host in (urllib.parse.urlparse(dominio).hostname or "").lower()


# Formas en que Drive escribe el token de confirmación dentro de la página
# intermedia. Se prueban en orden: primero el formulario (que es lo que manda
# la versión actual de la página), luego el enlace y por último el JSON que
# aparece en versiones antiguas.
_PATRONES_CONFIRM_DRIVE = (
    re.compile(rb'name="confirm"\s+value="([^"]+)"'),
    re.compile(rb"name=\'confirm\'\s+value=\'([^\']+)\'"),
    # `&confirm=` tal cual, o escapado como manda el HTML dentro de un atributo
    # (`&amp;confirm=`): los enlaces y las action de formulario de Drive van
    # escapados, y antes no se reconocía, así que la descarga no se reintenta.
    re.compile(rb"(?:[?&]|amp;)confirm=([A-Za-z0-9_.-]+)"),
    re.compile(rb'"confirm"\s*:\s*"([^"]+)"'),
)


def _extraer_token_confirmacion_drive(html_bytes):
    """Saca el token de confirmación de la página intermedia de Drive.

    Cuando el archivo es grande, Drive no devuelve el audio sino una página
    que dice «no puedes descargar sin confirmar» y trae ese token escondido.
    Sin él, la segunda petición devuelve otra vez la misma página.

    Se devuelve `None` si no aparece: entonces lo que llegó no es un
    formulario de confirmación sino otra cosa, y no se reintenta a ciegas.
    """
    if not html_bytes:
        return None
    for patron in _PATRONES_CONFIRM_DRIVE:
        m = patron.search(html_bytes)
        if not m:
            continue
        token = m.group(1).decode("utf-8", "ignore").strip()
        if token:
            return token
    return None


GROQ_MODELO = "openai/gpt-oss-120b"
VIREONIX_URL = "https://vireonix.ai/v1/chat/completions"
# NVIDIA (Step 5 Preview): endpoint OpenAI-compatible verificado contra el
# catálogo público (GET /v1/models lo lista como stepfun-ai/step-5-preview).
# La clave va en datos/ia_nvidia.key; sin ella la fuente queda NO disponible
# en el catálogo y «auto» ni siquiera la considera.
NVIDIA_URL = "https://integrate.api.nvidia.com/v1/chat/completions"
NVIDIA_MODELO = "stepfun-ai/step-5-preview"

# Runcomputer (v15.20.39): API OpenAI-compatible con modelos GRATUITOS.
# Solo se usan los dos de coste 0 declarado por el proveedor:
#   · deepseek-v4.1-flash-1017  → texto general (visión y tools incluidos)
#   · subq-savant-1.4-free      → contextos enormes (4M de tokens)
# La clave va en datos/ia_runcomputer.key; sin ella la fuente queda NO
# disponible y «auto» ni siquiera la considera.
RUNCOMPUTER_URL = "https://api.runcomputer.id/v1/chat/completions"
RUNCOMPUTER_MODELO = "deepseek-v4.1-flash-1017"
RUNCOMPUTER_MODELO_LARGO = "subq-savant-1.4-free"

# FreeInference (v15.20.40): OpenAI-compatible. Modelo GLM-5.3 Flash
# (1M de contexto, texto + imagen). Su Cloudflare bloquea el User-Agent de
# Python: TODA petición (catálogo incluido) lleva el de un navegador.
FREEINFERENCE_URL = "https://freeinference.org/v1/chat/completions"
FREEINFERENCE_MODELO = "glm-5.3-flash"
FREEINFERENCE_UA = (
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
    "AppleWebKit/605.1.15 (KHTML, like Gecko) "
    "Version/17.0 Safari/605.1.15"
)

# Ficheros de gestión (nunca se sirven).

EXT_OK = {
    ".html",
    ".js",
    ".mjs",
    ".css",
    ".json",
    ".txt",
    ".md",
    ".png",
    ".jpg",
    ".jpeg",
    ".gif",
    ".svg",
    ".ico",
    ".pdf",
    ".wav",
    ".mp3",
    ".webmanifest",
    ".bin",
}
NUNCA_SERVIR = {
    "acceso.json",
    "servidor.py",
    "ia_groq.key",
    "ia_nvidia.key",
    "ia_runcomputer.key",
    "ia_freeinference.key",
    "freellmapi.token",
    "ia_audio.key",
    "ia_tiempo_real.json",
    "ia_estado_fuentes.json",
    "ia_usuarios.json",
    "ia_admin_log.jsonl",
    "free_prueba.json",
    "recuperaciones.json",
    "oidc.json",
    "oidc_pruebas.json",
    "claves_pro.json",
    "config.json",
    "uso_ia.jsonl",
    "pro_solicitudes.json",
    "smtp.json",
    "usuarios.json",
    "proyectos_usuarios.json",
    "audio_nube.json",
    # copias de seguridad: la clave de cifrado y el historial
    # nunca salen del servidor
    "backup.py",
    "backup_clave.key",
    "backup_log.json",
    # segunda barrera (la primera es no servir `datos/` nunca):
    # credenciales de administración del router, sesiones vivas,
    # tokens de Drive y configuración de rclone
    "flm_admin.json",
    "sesiones.json",
    "drive_token.json",
    "drive_cliente.json",
    "rclone.conf",
    "servidor.log",
    "freellmapi.log",
    "bootstrap.json",
    "flm_pruebas.json",
    ".encryption-key",
    "flm_arranque.py",
    "flm_admin.py",
    # Auditoría 2026-12-21: faltaban estos ficheros de datos. Con
    # MDS_DATOS=datos/ ya los tapaba la regla de directorio, pero en una
    # instalación con DATOS=BASE (Mac/local) cualquier sesión podía leer
    # p. ej. mis_proyectos.json (proyectos de TODOS) por HTTP.
    "mis_proyectos.json",
    "biblioteca_fuentes.json",
    "fuentes_estado.json",
    "descubrimiento_estado.json",
    "introspeccion.json",
    "novedades_vistas.json",
    "novedades.json",
    "latido.json",
    "backup_aviso_estado.json",
    "diagnostico_arranque.json",
    "diagnostico_opencode.json",
}

CONFIG_POR_DEFECTO = {
    # ---------------- IA: control global, individual y límites ----------------
    # Interruptor general. Apagado, NINGÚN usuario puede usar las funciones de
    # IA (las comprobaciones de credenciales del administrador siguen
    # funcionando: son de diagnóstico, no de uso).
    "ia_global_activa": True,
    # Proveedor global: auto | groq | vireonix | freellmapi | nvidia | ninguna.
    # Si es uno concreto, el servidor lo aplica a TODAS las funciones, las
    # pida quien las pida: ningún módulo puede salírselo.
    "ia_proveedor_defecto": "auto",  # auto | groq | vireonix | freellmapi
    # | nvidia | ninguna
    # Límites por usuario (0 = sin límite). Se cuentan en el servidor, antes
    # de llamar al proveedor, y se registra el rechazo con su motivo.
    "ia_limite_min": 10,
    "ia_limite_hora": 100,
    "ia_limite_dia": 400,
    "ia_limite_tokens_dia": 0,  # 0 = sin límite (muchos proveedores no
    # informan de tokens)
    # Alertas: pico de peticiones en 10 min por usuario. El bloqueo automático
    # está APAGADO a propósito (evita falsos positivos); el administrador decide.
    "ia_alerta_pico": 25,
    "ia_bloqueo_auto": False,
    # Registro: guardar un resumen auditable de cada petición (hash + primeros
    # caracteres) y cuántos días se conserva antes de rotar.
    "ia_registro_contenido": True,
    "ia_retencion_dias": 90,
    "dias_prueba": 7,
    # Acceso Free por código de un solo uso que llega por correo.
    # NO hay enlace mágico: el código se escribe a mano en la pantalla, así
    # que tiene que ser corto de teclear pero imposible de adivinar. 6 dígitos
    # con caducidad corta, 5 intentos por código y un límite de envíos por
    # correo y por hora. Todos los valores se pueden ajustar desde Admin.
    "free_codigo_largo": 6,
    "free_codigo_minutos": 15,
    "free_codigo_intentos": 5,
    "free_reenvio_seg": 60,
    "free_envios_hora": 5,
    "pro_precio": "15 €/año",
    "bizum_telefono": "",  # solo se muestra en el flujo Pro
    # PAYMENT_LINK pendent d'omplir pel coordinador (27/12/2026): Payment
    # Link del compte DETECTSTUDIO per a «SkateDS Pro» (15 €/any, 365 dies).
    # Es pot omplir des d'Administració → Configuració sense tocar codi.
    # Mentre sigui buit, el botó «Pagar»/«Ordaindu» NO es mostra i queda el
    # flux de sempre (sol·licitud + Bizum + clau Pro manual).
    "payment_link_pro": "https://buy.stripe.com/aFa9AUdl85s83M92d9a3u0b",
    # Importador de audio desde URL (YouTube y compañía, vía yt-dlp).
    #
    # `importar_url_solo_admin` está APAGADO a propósito: mientras esté en
    # `False` cualquiera con sesión puede usarlo, que es lo que hace falta
    # para probarlo en privado. Al ponerlo en `True` pasa a exigir rol de
    # administrador, y el botón desaparece además en la interfaz.
    #
    # El interruptor está puesto en el servidor, no en el navegador, porque
    # ocultar un botón no restringe nada: la comprobable de verdad es la de
    # aquí. Ponerlo en `True` es todo lo que hace falta.
    "importar_url_solo_admin": False,
    # URL pública por la que se entra a esta instalación. La usa el acceso con
    # proveedores externos (Google y compañía) para construir el redirect_uri,
    # y TIENE que ser la que esté autorizada en la consola del proveedor.
    # Antes no estaba aquí, así que `config_guardar()` la descartaba en
    # silencio y no había forma de cambiarla desde la app.
    "url_base": "http://localhost:8642/",
    "texto_prueba_caducada": "Tu prueba gratuita ha caducado. Introduce una clave Pro para seguir usando SkateDS.",
    # Segundos que permanece a la vista el aviso automático de novedades de
    # la versión (el cuadro que sale la primera vez que se entra). El
    # administrador lo cambia en Administración y sirve para todos los
    # usuarios. Razonable: entre 3 y 60 segundos.
    "novedades_segundos": 10,
    "texto_ia_fallo": "La IA no está disponible ahora mismo; la app sigue funcionando con sus criterios propios.",
    # Texto PROVISIONAL para instalaciones nuevas. La política definitiva se
    # escribe en Administración → Configuración → «Política de privacidad», que
    # la guarda en datos/config.json y tiene prioridad sobre este valor. Este
    # dice lo mismo que hace el código y NO inventa ningún dato del responsable:
    # mientras no se rellene el campo, el contacto es «el administrador».
    "politica_privacidad": (
        "POLÍTICA DE PRIVACIDAD DE SKATEDS\n"
        "\n"
        "1. Qué datos se guardan y para qué.\n"
        "SkateDS guarda lo necesario para que la aplicación funcione: tu usuario, tu correo, tu contraseña (guardada como hash con salt, nunca en claro), el idioma y el rol de la cuenta, tus proyectos y músicas, el registro de uso de la IA (qué función usaste y cuándo, nunca el contenido completo de tus peticiones), y las sesiones abiertas. La prueba gratuita guarda además el correo, un identificador del dispositivo y una IP resumida, solo para evitar abusos. No se recogen datos con fines comerciales ni de publicidad.\n"
        "\n"
        "2. Quién más trata tus datos.\n"
        "SkateDS no vende datos ni los cede a terceros con ánimo de lucro. Para poder funcionar, algunos proveedores tratan los datos imprescindibles: OuiHeberg (alojamiento del servidor, donde se guardan los archivos), Google (inicio de sesión con cuenta Google, si lo usas, y Google Drive para las copias de seguridad, si el administrador las activa), el servicio de correo (Gmail) que envía los códigos de verificación y las claves Pro, y —solo si el administrador configura un proveedor de IA— el proveedor elegido (por ejemplo NVIDIA, Groq, Vireonix, Runcomputer o FreeInference), que recibe únicamente el texto de la petición que tú hagas. Puedes consultar en todo momento qué proveedores hay activos en el panel de administración.\n"
        "\n"
        "3. Tus derechos y cómo ejercerlos.\n"
        "Puedes pedir el acceso, la corrección, la supresión, la oposición, la limitación o la portabilidad de tus datos escribiendo al administrador de la aplicación; no hace falta ningún formulario. Lo que ocurre entonces, dicho con claridad: el administrador puede borrar tu cuenta desde el panel (Administración → Usuarios). Las cuentas creadas por correo sin contraseña se bloquean en lugar de borrarse, y tus proyectos guardados no se borran automáticamente con la cuenta: puedes pedir que se borren también. SkateDS no dispone todavía de un borrado automático desde la propia cuenta: es una gestión que hace el administrador.\n"
        "\n"
        "4. Uso fraudulento.\n"
        "Compartir claves, suplantar a otra persona o usar la aplicación de forma automatizada y abusiva es motivo de bloqueo inmediato del acceso y de revocación de las sesiones abiertas.\n"
        "\n"
        "5. Clave Pro.\n"
        "La clave Pro es de un solo uso, queda ligada al dispositivo en el que se activa por primera vez y dura 365 días desde su activación. Si la pierdes, el administrador puede reenviártela desde el panel.\n"
        "\n"
        "Los datos se guardan en el servidor de la aplicación y en las copias de seguridad cifradas que el administrador haya configurado. El texto definitivo, con el nombre y el correo del responsable, se publica desde Administración → Configuración.\n"
    ),
    # Copias de seguridad (ver backup.py). Apagadas hasta que el admin las active.
    "backup": {
        "activo": False,
        "destino": "",  # p. ej. "gdrive:mds-backups-musicdetectstudio"
        "cadencia_horas": 168,  # 168 = una vez por semana
        "retener": 7,  # copias que se quedan en la nube
        "cifrar": True,  # los secretos van cifrados aparte
        "timeout_s": 300,
    },
}

SESIONES = {}  # token -> {"caduca": epoch, "rol": str, "usuario": str}
_SESION_LOCK = threading.Lock()
_FALLOS = {}  # clave -> {"n": int, "hasta": epoch} (auditoría 2026-12-21)
_FALLOS_LOCK = threading.Lock()


def _contexto_ssl():
    """Contexto TLS verificado (nunca desactivamos la verificación)."""
    try:
        import certifi  # type: ignore

        return ssl.create_default_context(cafile=certifi.where())
    except Exception:
        pass
    for ruta in ("/etc/ssl/cert.pem", "/etc/ssl/certs/ca-certificates.crt"):
        if os.path.isfile(ruta):
            try:
                return ssl.create_default_context(cafile=ruta)
            except Exception:
                continue
    return ssl.create_default_context()


_SSL = _contexto_ssl()


# ---------------- HTTPS opcional ----------------
def cargar_tls():
    """Certificado del servidor, o None si no hay ninguno.

    Dentro de Home Assistant el certificado de Let's Encrypt que genera el
    add-on DuckDNS vive en /ssl (montado en solo lectura). Si no está, la app
    sirve en HTTP y todo sigue funcionando: el HTTPS solo hace falta para
    abrirla desde fuera de casa.
    """
    carpetas = []
    if os.environ.get("MDS_TLS_DIR"):
        carpetas.append(os.environ["MDS_TLS_DIR"])
    carpetas.append("/ssl")
    carpetas.append(os.path.join(DATOS, "tls"))
    for carpeta in carpetas:
        cert = os.path.join(carpeta, "fullchain.pem")
        clave = os.path.join(carpeta, "privkey.pem")
        if not (os.path.isfile(cert) and os.path.isfile(clave)):
            continue
        try:
            ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
            ctx.load_cert_chain(cert, clave)
            return ctx, carpeta
        except Exception as e:
            print("Certificado de %s no válido: %s" % (carpeta, e))
    return None, None


def carpetas_tls():
    """Dónde puede estar el certificado, en orden de preferencia."""
    carpetas = []
    if os.environ.get("MDS_TLS_DIR"):
        carpetas.append(os.environ["MDS_TLS_DIR"])
    carpetas.append("/ssl")
    carpetas.append(os.path.join(DATOS, "tls"))
    return carpetas


# ---------- leer la fecha de caducidad del certificado (sin dependencias) ----------
def _der_tlv(d, i):
    """Devuelve (etiqueta, inicio, fin, siguiente) de un bloque DER."""
    etiqueta = d[i]
    i += 1
    largo = d[i]
    i += 1
    if largo & 0x80:
        cuantos = largo & 0x7F
        largo = int.from_bytes(d[i : i + cuantos], "big")
        i += cuantos
    fin = i + largo
    return etiqueta, i, fin, fin


def _fechas_der(d):
    fechas = []

    def recorre(i, fin):
        while i < fin:
            try:
                etiqueta, ini, f, siguiente = _der_tlv(d, i)
            except IndexError:
                return
            if etiqueta == 0x30:  # SEQUENCE: se mira dentro
                recorre(ini, f)
            elif etiqueta in (0x17, 0x18):  # UTCTime / GeneralizedTime
                fechas.append(d[ini:f].decode("ascii", "replace"))
            i = siguiente

    try:
        _, ini, fin, _ = _der_tlv(d, 0)
        recorre(ini, fin)
    except Exception:
        return []
    return fechas[:2]


def _fecha_der_texto(texto):
    """'260304053324Z' o '20260304053324Z' -> datetime, o None."""
    try:
        import datetime

        limpio = texto.strip().rstrip("Z")
        if "T" in limpio or len(limpio) == 14:
            return datetime.datetime.strptime(limpio, "%Y%m%d%H%M%S")
        return datetime.datetime.strptime(limpio, "%y%m%d%H%M%S")
    except Exception:
        return None


def estado_certificado(cabeceras=None):
    """Qué certificado está usando la app y cuándo caduca.

    Sirve para que el administrador sepa de un vistazo cuándo toca renovar.
    DuckDNS lo renueva solo un mes antes, así que aquí solo hay que avisar
    si algo se ha quedado viejo por el camino.
    """
    import datetime
    import base64
    import re

    proto, host = _reenviado_proxy(cabeceras or {})

    rutas = []
    for carpeta in carpetas_tls():
        rutas.append(os.path.join(carpeta, "fullchain.pem"))

    info = {
        "configurado": False,
        "ruta": "",
        "caduca": "",
        "dias": None,
        "vigente": False,
        "dominios": [],
        "aviso": "",
        "modo": "",
        # Con que el proxy diga «https» ya sabemos que el TLS no está en el
        # contenedor. El dominio es un extra: puede no venir en la cabecera.
        "detras_de_proxy": proto == "https",
        "dominio_publico": host,
    }
    elegida = ""
    for ruta in rutas:
        if os.path.isfile(ruta):
            elegida = ruta
            break
    if not elegida:
        if proto == "https":
            # Sin certificado local A PROPÓSITO: el HTTPS lo resuelve el proxy
            # del alojamiento (Let's Encrypt, renovación automática). No hay
            # nada que configurar ni renovar dentro del contenedor.
            info["configurado"] = True
            info["vigente"] = True
            info["modo"] = "proxy"
            info["aviso"] = (
                "El HTTPS lo gestiona el proxy del alojamiento "
                "(Let's Encrypt, renovación automática). No hace "
                "falta un certificado dentro del contenedor."
            )
        else:
            info["modo"] = "ninguno"
            info["aviso"] = "No hay certificado: la app solo se abre dentro de casa."
        return info
    info["modo"] = "local"

    info["ruta"] = elegida
    info["configurado"] = True
    try:
        with open(elegida, "rb") as f:
            crudo = f.read()
        m = re.search(
            rb"-----BEGIN CERTIFICATE-----(.+?)-----END CERTIFICATE-----", crudo, re.S
        )
        if not m:
            info["aviso"] = "El archivo de certificado está dañado."
            return info
        der = base64.b64decode(re.sub(rb"\s+", b"", m.group(1)))
        fechas = _fechas_der(der)
        if len(fechas) < 2:
            info["aviso"] = "No se pudo leer la fecha del certificado."
            return info
        cad = _fecha_der_texto(fechas[1])
        if cad is None:
            info["aviso"] = "No se pudo entender la fecha del certificado."
            return info
        info["caduca"] = cad.strftime("%Y-%m-%d %H:%M")
        dias = (cad - datetime.datetime.utcnow()).days
        info["dias"] = dias
        info["vigente"] = dias > 0
        if dias <= 0:
            info["aviso"] = (
                "El certificado ha caducado. Avisa a quien gestiona "
                "DuckDNS para que lo renueve."
            )
        elif dias < 20:
            info["aviso"] = (
                "Quedan %d días para que caduque. Debería renovarse "
                "solo, pero conviene comprobarlo." % dias
            )
    except Exception as e:
        info["aviso"] = "No se pudo leer el certificado (%s)." % e

    # Dominios que cubre: dentro del certificado van como texto plano, así que
    # se buscan en los bytes (no en el archivo, que está en base64).
    try:
        m = re.search(
            rb"-----BEGIN CERTIFICATE-----(.+?)-----END CERTIFICATE-----", crudo, re.S
        )
        if m:
            der = base64.b64decode(re.sub(rb"\s+", b"", m.group(1)))
            for nombre in re.findall(
                rb"[a-zA-Z0-9*][a-zA-Z0-9.\-*]{2,}\.[a-zA-Z]{2,}", der
            ):
                texto_nombre = nombre.decode("ascii", "replace")
                if texto_nombre not in info["dominios"]:
                    info["dominios"].append(texto_nombre)
    except Exception:
        pass
    return info


# ---------------- APIs que siguen abiertas con la prueba caducada ----------------
# Con la prueba gratuita vencida el usuario no puede trabajar, pero sí debe
# poder mirar su estado y meter una clave Pro (por ejemplo si acaba de pagar).
LIBERADAS_SIN_PRO = {
    "/api/rol",
    "/api/clave_pro/estado",
    "/api/salir",
    "/api/cambiar_clave",
}


# ---------------- credenciales admin (hash PBKDF2, nunca en claro) ----------------


def leer_acceso():
    try:
        with open(ARCHIVO_ACCESO, "r", encoding="utf-8") as f:
            d = json.load(f)
        if d.get("usuario") and d.get("sal") and d.get("hash"):
            return d
    except Exception:
        pass
    return None


def hash_clave(clave, sal_hex):
    sal = bytes.fromhex(sal_hex)
    return hashlib.pbkdf2_hmac("sha256", clave.encode("utf-8"), sal, SAL_ITER).hex()


def verificar_clave(clave, sal_hex, hash_hex):
    return hmac.compare_digest(hash_clave(clave, sal_hex), hash_hex)


# ---------------- gestión: config, claves Pro, uso de IA ----------------


def config_leer():
    cfg = dict(CONFIG_POR_DEFECTO)
    try:
        with open(ARCHIVO_CONFIG, "r", encoding="utf-8") as f:
            cfg.update(json.load(f))
    except Exception:
        pass
    # Migración de la política heredada. La política se guarda en
    # datos/config.json, y en las instalaciones que vinieron de
    # MusicDetectStudio sigue ahí el texto viejo, marca incluida: bastaba
    # corregir el valor por defecto del código y las pantallas seguirían
    # mostrando el título «POLÍTICA DE PRIVACIDAD DE MUSICDETECTSTUDIO».
    # Si lo guardado es ese texto (o está vacío), se usa el actual. No se
    # escribe nada en disco: quien guarde la configuración lo consolidará, y
    # un texto propio y ya corregido se respeta tal cual.
    pol = str(cfg.get("politica_privacidad") or "")
    if not pol.strip() or "MUSICDETECTSTUDIO" in pol.upper():
        cfg["politica_privacidad"] = CONFIG_POR_DEFECTO["politica_privacidad"]
    return cfg


def config_guardar(parcial):
    cfg = config_leer()
    for k, v in (parcial or {}).items():
        if k in CONFIG_POR_DEFECTO:
            cfg[k] = v
    with open(ARCHIVO_CONFIG, "w", encoding="utf-8") as f:
        json.dump(cfg, f, ensure_ascii=False, indent=1)
    return cfg


# ---------- Biblioteca: configuración de fuentes externas ----------
#
# Aquí se guarda SOLO la configuración: qué fuente hay, cuál es su URL, cuándo se
# comprobó y en qué estado está. Nunca una lista de archivos de audio, nunca un
# archivo, nunca una credencial. El inventario que se ve en pantalla se
# reconstruye leyendo la fuente cada vez, con lo que ella diga ese día.
#
# Esto no es un almacén de música: es una libreta de direcciones.


def biblioteca_config_lista(dic):
    """El registro como LISTA, que es la forma con la que trabaja el cliente.

    En disco y en memoria se guarda como diccionario indexado por id, porque
    así buscar una fuente es mirar una clave y no recorrer una lista. Pero lo
    que sale por la API es una lista: es lo que espera el cliente, y una lista
    se puede leer en cualquier orden sin depender del nombres de las claves.
    """
    if not isinstance(dic, dict):
        return []
    salida = []
    for ident in sorted(dic.keys()):
        fuente = dict(dic[ident] or {})
        fuente.setdefault("id", ident)
        salida.append(fuente)
    return salida


def biblioteca_config_leer():
    try:
        with open(ARCHIVO_BIBLIOTECA, "r", encoding="utf-8") as f:
            datos = json.load(f)
        return datos if isinstance(datos, dict) else {}
    except Exception:
        return {}


def biblioteca_config_guardar(parcial):
    """Guarda solo campos de CONFIGURACIÓN. Cualquier otra cosa se rechaza.

    Es una lista blanca, no negra: así, aunque alguien invente un campo nuevo
    en el futuro, lo que llegue aquí se ignora en vez de guardarse.
    """
    datos = biblioteca_config_leer()
    # `tipo` es de configuración y no de contenido: dice cómo se LEE la fuente
    # (carpeta de Drive o manifiesto JSON). Sin él, toda fuente añadida por el
    # administrador se quedaría como Drive y un manifiesto no se podría declarar.
    permitidos = {
        "id",
        "url",
        "nombre",
        "activa",
        "tipo",
        "estado",
        "ultima_comprobacion",
        "ultimo_error",
        "elementos",
        "nota",
        "aporta",
    }
    # `quitar` NO borra el registro: lo deja MARCADO como quitado. Hace falta
    # porque las fuentes que trae el código vuelven a aparecer siempre (la
    # lista la pone el código, no el guardado), así que sin esta marca la fila
    # volvería a la pantalla nada más recargar. Hace falta además porque aquí
    # solo se ACTUALIZA lo que llega: lo que no se manda no se borra.
    # Se hace ANTES de escribir lo que llega, por si una se quita y se vuelve a
    # añadir en el mismo envío: entonces manda lo que llega, que quita la marca.
    for ident in (parcial or {}).get("quitar", []):
        if not isinstance(ident, str) or not ident:
            continue
        datos[ident[:60]] = {"id": ident[:60], "quitada": True}
    for fuente in (parcial or {}).get("fuentes", []):
        if not isinstance(fuente, dict):
            continue
        ident = str(fuente.get("id", ""))[:60]
        if not ident:
            continue
        # Se SUMA a lo que ya había, no lo sustituye: quien consulta una fuente
        # manda solo su estado, y con el reemplazo cada consulta se llevaba por
        # delante el `tipo` y el `nombre` que había guardado el administrador.
        limpio = dict(datos.get(ident) or {})
        for k in permitidos:
            if k in fuente:
                limpio[k] = fuente[k]
        limpio.pop("quitada", None)
        limpio["id"] = ident
        # La URL se acota y se guarda tal cual; no se normaliza ni se amplía a
        # un dominio que no sea el de la fuente.
        if "url" in limpio:
            limpio["url"] = str(limpio["url"]).strip()[:500]
        datos[ident] = limpio
    try:
        with open(ARCHIVO_BIBLIOTECA, "w", encoding="utf-8") as f:
            json.dump(datos, f, ensure_ascii=False, indent=1)
        os.chmod(ARCHIVO_BIBLIOTECA, 0o600)
    except Exception:
        pass
    return datos


def _hash_secreto(valor):
    """Empremta SHA-256 d'un secret (token de sessió o clau Pro).

    A disc només hi va l'empremta: qui llegeixi el fitxer no pot fer-la
    servir per entrar. El secret de veritat només el té el navegador
    (cookie) o la persona que va rebre la clau Pro.
    """
    return hashlib.sha256(str(valor or "").encode("utf-8")).hexdigest()


def _pista_clave(clave):
    clave = str(clave or "").strip()
    return ("MDS-\u2026" + clave[-4:]) if len(clave) >= 4 else "MDS-\u2026"


def _migrar_registro_clave(reg):
    """Passa un registre amb clau en clar a hash+pista. True si ha canviat."""
    if not isinstance(reg, dict):
        return False
    clave = str(reg.get("clave") or "").strip()
    if not clave:
        return False
    reg["clave_hash"] = _hash_secreto(clave)
    reg["clave_pista"] = _pista_clave(clave)
    reg["clave"] = None
    return True


def _registro_clave_coincide(reg, clave):
    clave = str(clave or "").strip()
    if not clave or not isinstance(reg, dict):
        return False
    h = str(reg.get("clave_hash") or "")
    if h:
        return hmac.compare_digest(h, _hash_secreto(clave))
    # Registre antic encara sense migrar (la migració en llegir el cobreix,
    # però la comprovació no depèn d'ella).
    return hmac.compare_digest(str(reg.get("clave") or "").strip(), clave)


def _registro_clave_es_pista(reg, valor):
    valor = str(valor or "").strip()
    return bool(valor) and isinstance(reg, dict) and valor == str(
        reg.get("clave_pista") or ""
    )


def _clave_para_mostrar(reg):
    if not isinstance(reg, dict):
        return None
    if reg.get("clave_pista"):
        return reg["clave_pista"]
    if reg.get("clave"):
        return _pista_clave(reg["clave"])
    return None


def claves_pro_leer():
    try:
        with open(ARCHIVO_CLAVES_PRO, "r", encoding="utf-8") as f:
            d = json.load(f)
        lista = d.get("claves", []) if isinstance(d, dict) else []
    except Exception:
        return []
    # Migració compatible: claus antigues en clar -> hash, en el mateix
    # moment de llegir-les. La clau de la persona continua funcionant.
    # OJO: any() s'aturaria a la primera; cal migrar-les TOTES.
    if [_migrar_registro_clave(c) for c in lista if isinstance(c, dict)].count(True):
        try:
            claves_pro_guardar(lista)
        except Exception:
            pass
    return lista


def claves_pro_guardar(lista):
    # Con 0600, no con el 0644 que da el sistema por defecto: este fichero
    # lleva las CLAVES PRO. Que no se sirva por HTTP (NUNCA_SERVIR) no basta:
    # en un Mac compartido o con una copia mal hecha, cualquiera podría
    # leerlo. Se escribe atómico para no dejarlo a medias si algo falla.
    _json_seguro(ARCHIVO_CLAVES_PRO, {"claves": lista})


def clave_pro_buscar(clave):
    """Busca una clave Pro en los DOS almacenes y la devuelve normalizada.

    POR QUÉ EXISTE (hallazgo D1 de la auditoría):

    Hay dos almacenes y no se van a unificar (decisión de producto: hay datos
    en producción y unificar ahora sería más arriesgado que leer dos):

      · `pro_solicitudes.json` — la vía en línea: alguien solicita, el admin
        confirma el pago, se genera la clave ahí dentro y se manda por correo.
      · `claves_pro.json` — la vía manual: el admin crea la clave directamente
        (venta por otro canal, prueba,.regalo).

    El fallo era que **activar solo miraba el primero**: una clave creada por
    el admin se guardaba con `activa: true` y aun así era inactivable, porque el
    lector no la encontraba nunca. El ciclo no cerraba.

    Ahora la lectura conoce las dos fuentes. Lo que NO se hace es mezclarlas ni
    migrar datos: siguen siendo dos ficheros, y quien quiera unificarlos lo
    tendrá que decidir con criterio (ver `docs/PENDIENTES.md`).

    Devuelve `None` si no está, o un registro con:
      `origen` ("solicitud" | "admin"), `clave`, `revocada`, `dispositivo`,
      `activa`, `indice` (posición en su almacén, para poder actualizarla).
    """
    clave = str(clave or "").strip()
    if not clave:
        return None
    solicitudes = pro_leer()
    for i, s in enumerate(solicitudes):
        if _registro_clave_coincide(s, clave):
            return {
                "origen": "solicitud",
                "indice": i,
                "clave": clave,
                # En la vía en línea la clave existe cuando el pago está
                # confirmado. Sin eso, no es activable.
                "pagada": s.get("estado") == "pagada",
                "revocada": bool(s.get("revocada")),
                "dispositivo": s.get("dispositivo") or "",
                "activa": s.get("activa") or "",
                "email": s.get("email") or "",
                "registro": s,
            }
    claves = claves_pro_leer()
    for i, c in enumerate(claves):
        if _registro_clave_coincide(c, clave):
            return {
                "origen": "admin",
                "indice": i,
                "clave": clave,
                # En la vía manual la clave se crea ya viva: el admin la
                # generó precisamente para poder usarla.
                "pagada": True,
                "revocada": not c.get("activa", True),
                "dispositivo": c.get("dispositivo") or "",
                "activa": c.get("activa_en") or "",
                "email": c.get("email") or "",
                "registro": c,
            }
    return None


def clave_pro_activar_registro(info, dispositivo):
    """Deja la clave ligada al dispositivo. Devuelve (ok, mensaje).

    Aquí se comprueba TODO, incluido que la clave esté pagada. La primera
    versión lo dejaba solo en el endpoint, y las pruebas lo cazaron: llamada
    desde cualquier otro sitio, una clave de una solicitud sin pagar se
    activaba. Una condición que solo existe en un sitio es una condición que
    otro día no se cumple.
    """
    if info is None:
        return False, "clave no válida o no pagada"
    if not info.get("pagada"):
        return False, "clave no pagada"
    if info["revocada"]:
        return False, "clave revocada"
    if info["dispositivo"] and info["dispositivo"] != dispositivo:
        return False, "esta clave ya está activada en otro dispositivo"
    ahora = time.strftime("%Y-%m-%d %H:%M:%S")
    if not info["dispositivo"]:
        info["dispositivo"] = dispositivo
        info["activa"] = ahora
        if info["origen"] == "solicitud":
            lista = pro_leer()
            if 0 <= info["indice"] < len(lista):
                sol = lista[info["indice"]]
                sol["dispositivo"] = dispositivo
                sol["activa"] = ahora
                pro_guardar(lista)
        else:
            lista = claves_pro_leer()
            if 0 <= info["indice"] < len(lista):
                c = lista[info["indice"]]
                c["dispositivo"] = dispositivo
                c["activa_en"] = ahora
                claves_pro_guardar(lista)
    return True, ""


def clave_pro_valida(clave):
    clave = str(clave or "").strip()
    if not clave:
        return False
    return any(
        _registro_clave_coincide(c, clave) and c.get("activa", True)
        for c in claves_pro_leer()
    )


def uso_leer(limite=None):
    try:
        with open(ARCHIVO_USO_IA, "r", encoding="utf-8") as f:
            lineas = [json.loads(l) for l in f if l.strip()]
    except Exception:
        lineas = []
    return lineas[-limite:] if limite else lineas


def uso_reescribir(lineas):
    """Reescribe uso_ia.jsonl con las líneas dadas (borrado de errores).

    Devuelve True si el disco quedó actualizado. La escritura es atómica en
    la medida razonable: primero a un fichero hermano y después reemplazo;
    si algo falla, el registro original queda como estaba."""
    try:
        tmp = ARCHIVO_USO_IA + ".nueva"
        with open(tmp, "w", encoding="utf-8") as f:
            for l in lineas:
                f.write(json.dumps(l, ensure_ascii=False) + "\n")
        os.replace(tmp, ARCHIVO_USO_IA)
        return True
    except Exception:
        return False


# ==================================================================
# IA: acceso global e individual, límites, registro y alertas (v15.10.1)
#
# El servidor es el único sitio que decide. Ocultar un botón en el navegador
# no restringe nada: la comprobación de verdad está aquí, antes de gastar una
# sola llamada al proveedor. Orden de las comprobaciones:
#
#   1. sesión válida (identidad de verdad, no un nombre de pantalla);
#   2. interruptor global (`ia_global_activa`);
#   3. permiso individual del usuario (`ia_usuarios.json`);
#   4. rol y función: sin cuenta identificada no hay a quién aplicar límites
#      ni a quién bloquear, así que las sesiones anónimas no usan IA;
#   5. límites de consumo (minuto / hora / día, y tokens si el proveedor los
#      informa);
#   6. disponibilidad del proveedor (el cortacircuito de §8b, que sigue).
#
# El proveedor global se APLICA aquí mismo: si el administrador elige uno
# concreto, ese es el que se usa, lo pida quien lo pida.
# ==================================================================

# Contadores en memoria para los límites (se cargan del registro al arrancar,
# así un reinicio no «regala» cuota). uid -> [epoch, epoch, ...]
_IA_CONTEO = {}
_IA_CONTEO_LOCK = threading.Lock()


# ------------------------------------------------------------------
# PRUEBA GENERAL DE MODELOS DEL ROUTER (v15.18.1)
#
# Estado en memoria + último resultado en datos/flm_pruebas.json. Nunca
# credenciales: solo plataforma, modelo, ok y motivo.
# ------------------------------------------------------------------
ARCHIVO_FLM_PRUEBAS = _d("flm_pruebas.json")
_FLM_PRUEBA = {"en_curso": False, "hechos": 0, "total": 0, "correctos": 0, "fallos": 0}


def _ahora_str():
    return datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S")


def _flm_prueba_guardar(d):
    try:
        tmp = ARCHIVO_FLM_PRUEBAS + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            f.write(json.dumps(d, ensure_ascii=False, indent=1))
        os.replace(tmp, ARCHIVO_FLM_PRUEBAS)
        try:
            os.chmod(ARCHIVO_FLM_PRUEBAS, 0o600)
        except OSError:
            pass
    except OSError:
        pass


def _flm_prueba_resumen():
    """Lo que ve el panel: avance actual más el último resultado completo."""
    ultimo = {}
    try:
        with open(ARCHIVO_FLM_PRUEBAS, "r", encoding="utf-8") as f:
            ultimo = json.load(f) or {}
    except (OSError, ValueError):
        ultimo = {}
    return {
        "ok": True,
        "en_curso": bool(_FLM_PRUEBA.get("en_curso")),
        "hechos": _FLM_PRUEBA.get("hechos", 0),
        "total": _FLM_PRUEBA.get("total", 0),
        "correctos": _FLM_PRUEBA.get("correctos", 0),
        "fallos": _FLM_PRUEBA.get("fallos", 0),
        "empezado": _FLM_PRUEBA.get("empezado") or ultimo.get("empezado"),
        "proveedor": _FLM_PRUEBA.get("proveedor") or ultimo.get("proveedor"),
        "error": _FLM_PRUEBA.get("error") or ultimo.get("error", ""),
        "ultimo": {
            "terminado": ultimo.get("terminado") or ultimo.get("empezado"),
            "total": ultimo.get("total", 0),
            "correctos": ultimo.get("correctos", 0),
            "fallos": ultimo.get("fallos", 0),
        },
    }


def ia_admin_log(accion, detalle="", admin=""):
    """Registro de acciones administrativas sobre la IA (quién, qué, cuándo).

    No guarda secretos: solo el nombre del administrador, la acción y un
    detalle en texto. Se puede consultar desde el panel y sirve para saber
    por qué un usuario dejó de tener IA."""
    try:
        linea = json.dumps(
            {
                "ts": time.strftime("%Y-%m-%d %H:%M:%S"),
                "epoch": round(time.time(), 3),
                "admin": admin or "",
                "accion": accion,
                "detalle": (detalle or "")[:400],
            },
            ensure_ascii=False,
        )
        with open(ARCHIVO_IA_ADMIN_LOG, "a", encoding="utf-8") as f:
            f.write(linea + "\n")
    except Exception:
        pass


def ia_admin_log_leer(limite=200):
    try:
        with open(ARCHIVO_IA_ADMIN_LOG, "r", encoding="utf-8") as f:
            return [json.loads(l) for l in f if l.strip()][-limite:][::-1]
    except Exception:
        return []


def ia_usuarios_leer():
    """Permisos individuales: {uid: {permitida, motivo, desde, auto}}."""
    try:
        with open(ARCHIVO_IA_USUARIOS, "r", encoding="utf-8") as f:
            d = json.load(f)
        return d.get("usuarios") or {}
    except Exception:
        return {}


def ia_usuarios_guardar(usuarios):
    try:
        tmp = ARCHIVO_IA_USUARIOS + ".nueva"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(
                {"version": 1, "usuarios": usuarios}, f, ensure_ascii=False, indent=1
            )
        os.replace(tmp, ARCHIVO_IA_USUARIOS)
        return True
    except Exception:
        return False


def ia_permiso_usuario(uid):
    """(permitida, motivo, desde, auto) de un usuario. Sin ficha → permitido."""
    if not uid:
        return True, "", 0, False
    ficha = ia_usuarios_leer().get(uid) or {}
    return (
        bool(ficha.get("permitida", True)),
        ficha.get("motivo") or "",
        float(ficha.get("desde") or 0),
        bool(ficha.get("auto")),
    )


def ia_fijar_permiso(uid, permitida, motivo="", admin="", auto=False):
    """Pone o quita el permiso de IA de UN usuario. No toca sus datos de cuenta."""
    usuarios = ia_usuarios_leer()
    if permitida:
        usuarios.pop(uid, None)
        ia_usuarios_guardar(usuarios)
        ia_admin_log("ia_permiso_si", "usuario %s" % uid, admin)
    else:
        usuarios[uid] = {
            "permitida": False,
            "motivo": (motivo or "")[:200],
            "desde": round(time.time(), 3),
            "auto": bool(auto),
        }
        ia_usuarios_guardar(usuarios)
        ia_admin_log("ia_permiso_no", "usuario %s: %s" % (uid, motivo), admin)
    return True


def ia_acceso(ses, cfg=None):
    """(ok, codigo, detalle) tras comprobar global, individual y rol.

    `codigo` es lo que ve el cliente para pintar el mensaje correcto; nunca
    es un error técnico del proveedor."""
    if cfg is None:
        cfg = config_leer()
    if not cfg.get("ia_global_activa", True):
        return False, "desactivada", ""
    if not ses:
        return False, "sin_sesion", ""
    if ses.get("rol") == "admin":
        # El administrador pasa siempre: es quien arregla las claves y quien
        # prueba los proveedores. Bloquearle el panel le impediría precisamente
        # arreglar lo que hay que arreglar.
        return True, "", ""
    uid = ses.get("usuario_id")
    if not uid:
        # Prueba anónima: no hay identidad sobre la que aplicar límites ni a
        # quien bloquear. Se puede usar la app entera; la IA no.
        return False, "anonimo", ses.get("usuario", "")
    permitida, motivo, _desde, _auto = ia_permiso_usuario(uid)
    if not permitida:
        return False, "bloqueado", motivo
    return True, "", ""


def ia_estado_sesion(ses, cfg=None):
    """Cómo está la IA para esta sesión: se puede usar, y si no, por qué.

    Lo usa la interfaz para no prometer lo que el servidor va a rechazar. La
    comprobación de verdad sigue siendo la del servidor en cada petición."""
    if cfg is None:
        cfg = config_leer()
    ok, codigo, detalle = ia_acceso(ses, cfg)
    glob = str(cfg.get("ia_proveedor_defecto") or "auto").lower().strip()
    return {
        "disponible": ok,
        "codigo": codigo,
        "motivo": detalle,
        "mensaje": IA_MENSAJES.get(codigo, ""),
        "global_activa": bool(cfg.get("ia_global_activa", True)),
        "proveedor_global": glob,
        "proveedor_efectivo": (glob if glob not in ("", "auto") else "auto"),
        "admin": bool((ses or {}).get("rol") == "admin"),
    }


IA_MENSAJES = {
    "anonimo": "Las funciones de IA necesitan una cuenta de usuario. Crea tu "
    "cuenta gratuita para poder usarlas.",
    "desactivada": "La IA está desactivada en estos momentos por el "
    "administrador de SkateDS.",
    "bloqueado": "No puedes usar las funciones de IA. El administrador de "
    "SkateDS ha restringido esta opción para tu cuenta.",
    "limite": "Has alcanzado el límite de uso de IA. Vuelve a intentarlo más tarde.",
    "sin_sesion": "sesión no válida",
}


def ia_limite_comprobar(uid, cfg=None):
    """(ok, codigo, detalle) de los límites de consumo de un usuario.

    Detalle lleva el número concreto («8/10 en el último minuto») para poder
    registrarlo y para que el mensaje no sea un «no» sin más."""
    if cfg is None:
        cfg = config_leer()
    ahora = time.time()
    with _IA_CONTEO_LOCK:
        lista = _IA_CONTEO.get(uid) or []
    lista = [t for t in lista if ahora - t < 86400]
    for segundos, clave in (
        (60, "ia_limite_min"),
        (3600, "ia_limite_hora"),
        (86400, "ia_limite_dia"),
    ):
        tope = int(cfg.get(clave, 0) or 0)
        if tope <= 0:
            continue
        n = sum(1 for t in lista if ahora - t < segundos)
        if n >= tope:
            return (
                False,
                "limite",
                "%d/%d en %s"
                % (n, tope, {60: "1 min", 3600: "1 h", 86400: "24 h"}[segundos]),
            )
    return True, "", ""


def ia_limite_anotar(uid):
    with _IA_CONTEO_LOCK:
        _IA_CONTEO.setdefault(uid, []).append(time.time())


def ia_revisar_abuso(uid, cfg, ses=None):
    """Detecta picos de uso y, SOLO si el administrador lo ha activado,
    bloquea a ESE usuario (nunca a la instalación entera).

    Devuelve el motivo si ha bloqueado, o "". Con `ia_bloqueo_auto` apagado
    (valor por defecto) no bloquea a nadie: solo avisa en el panel."""
    if not uid:
        return ""
    ahora = time.time()
    with _IA_CONTEO_LOCK:
        lista = _IA_CONTEO.get(uid) or []
    pico = sum(1 for t in lista if ahora - t < 600)
    umbral = int(cfg.get("ia_alerta_pico", 25) or 25)
    if pico <= umbral:
        return ""
    if cfg.get("ia_bloqueo_auto") and pico >= umbral * 3:
        ia_fijar_permiso(
            uid,
            False,
            "bloqueo automático: %d peticiones en 10 min (límite %d)" % (pico, umbral),
            admin="sistema",
            auto=True,
        )
        return "pico"
    return ""


def uso_estadisticas(usuario_id=None, dias=None):
    """Estadísticas de uso para el panel de administración.

    Con `usuario_id` solo las de ese usuario; sin él, las de toda la
    instalación. Lo que no se puede saber ( tokens que el proveedor no
    informa) se devuelve como `con_dato`, no como un cero: un cero sería
    inventar una medida."""
    lineas = uso_leer()
    if usuario_id:
        lineas = [l for l in lineas if l.get("usuario_id") == usuario_id]
    if dias:
        corte = time.time() - int(dias) * 86400
        lineas = [
            l
            for l in lineas
            if float(l.get("epoch") or 0) >= corte or not l.get("epoch")
        ]
    e = {
        "total": len(lineas),
        "ok": 0,
        "fallos": 0,
        "rechazados": 0,
        "duraciones": [],
        "por_funcion": {},
        "por_proveedor": {},
        "por_modelo": {},
        "por_resultado": {},
        "por_dia": {},
        "por_semana": {},
        "por_mes": {},
        "por_usuario": {},
        "tokens_in": 0,
        "tokens_out": 0,
        "tokens_con_dato": 0,
        "primero": "",
        "ultimo": "",
    }
    for l in lineas:
        res = l.get("resultado") or ("ok" if l.get("ok") else "fallo")
        e["por_resultado"][res] = e["por_resultado"].get(res, 0) + 1
        if res == "ok":
            e["ok"] += 1
        elif res in ("bloqueado", "rechazado", "limite"):
            e["rechazados"] += 1
        else:
            e["fallos"] += 1
        d = l.get("duracion_s")
        if isinstance(d, (int, float)):
            e["duraciones"].append(float(d))
        for clave, campo in (
            ("por_funcion", "funcion"),
            ("por_proveedor", "proveedor"),
            ("por_modelo", "modelo"),
        ):
            v = str(l.get(campo) or "?")
            e[clave][v] = e[clave].get(v, 0) + 1
        u = str(l.get("usuario") or l.get("usuario_id") or "?")
        e["por_usuario"][u] = e["por_usuario"].get(u, 0) + 1
        ts = l.get("ts") or ""
        if ts:
            e["primero"] = e["primero"] or ts
            e["ultimo"] = ts
            dia = ts[:10]
            e["por_dia"][dia] = e["por_dia"].get(dia, 0) + 1
            try:
                semana = time.strftime("%Y-%W", time.strptime(ts[:10], "%Y-%m-%d"))
                e["por_semana"][semana] = e["por_semana"].get(semana, 0) + 1
            except Exception:
                pass
            mes = ts[:7]
            e["por_mes"][mes] = e["por_mes"].get(mes, 0) + 1
        tk = l.get("tokens")
        if isinstance(tk, dict) and tk.get("con_dato"):
            e["tokens_con_dato"] += 1
            e["tokens_in"] += int(tk.get("in") or 0)
            e["tokens_out"] += int(tk.get("out") or 0)
    dur = e.pop("duraciones")
    e["duracion_media"] = round(sum(dur) / len(dur), 2) if dur else None
    e["duracion_max"] = round(max(dur), 2) if dur else None
    # Historial de bloqueos de este usuario (del registro administrativo).
    e["bloqueos"] = [
        a
        for a in ia_admin_log_leer(400)
        if usuario_id and usuario_id in (a.get("detalle") or "")
    ]
    return e


def ia_alertas(cfg=None, cabeceras=None):
    """Avisos de uso anormal, calculados del registro. Ninguno bloquea por su
    cuenta: llegan al panel y decide el administrador."""
    if cfg is None:
        cfg = config_leer()
    lineas = uso_leer()
    ahora = time.time()
    nombres = {}
    for u in usuarios_leer():
        nombres[u.get("id")] = u.get("usuario") or u.get("id")
    avisos = []
    # 1) pico de peticiones en 10 min
    picos = {}
    for l in lineas:
        ep = float(l.get("epoch") or 0)
        if ep and ahora - ep < 600 and l.get("usuario_id"):
            picos[l["usuario_id"]] = picos.get(l["usuario_id"], 0) + 1
    umbral = int(cfg.get("ia_alerta_pico", 25) or 25)
    for uid, n in sorted(picos.items(), key=lambda x: -x[1]):
        if n > umbral:
            avisos.append(
                {
                    "tipo": "pico",
                    "usuario": nombres.get(uid, uid),
                    "usuario_id": uid,
                    "valor": n,
                    "umbral": umbral,
                    "detalle": _msg("log_pico2", cabeceras, n, umbral),
                }
            )
    # 2) errores continuados por usuario (últimas 20 llamadas, 8 mínimo)
    por_u = {}
    for l in lineas:
        uid = l.get("usuario_id")
        if uid:
            por_u.setdefault(uid, []).append(l)
    for uid, ls in por_u.items():
        ult = ls[-20:]
        if len(ult) < 8:
            continue
        fallos = sum(1 for l in ult if not l.get("ok"))
        if fallos >= 8 and fallos / len(ult) >= 0.7:
            avisos.append(
                {
                    "tipo": "errores",
                    "usuario": nombres.get(uid, uid),
                    "usuario_id": uid,
                    "valor": fallos,
                    "umbral": 8,
                    "detalle": _msg("log_fallos", cabeceras, fallos, len(ult)),
                }
            )
    # 3) consumo desproporcionado: más del triple de la mediana diaria
    diarios = {}
    for l in lineas:
        uid = l.get("usuario_id")
        ts = l.get("ts") or ""
        if uid and ts:
            diarios[(uid, ts[:10])] = diarios.get((uid, ts[:10]), 0) + 1
    if diarios:
        vals = sorted(diarios.values())
        med = vals[len(vals) // 2]
        for (uid, dia), n in sorted(diarios.items(), key=lambda x: -x[1])[:5]:
            if med >= 2 and n >= med * 3 and n >= 20:
                avisos.append(
                    {
                        "tipo": "consumo",
                        "usuario": nombres.get(uid, uid),
                        "usuario_id": uid,
                        "valor": n,
                        "umbral": med * 3,
                        "detalle": _msg("log_peticiones", cabeceras, n, dia, med),
                    }
                )
    # 4) quién está bloqueado ahora mismo
    for uid, f in ia_usuarios_leer().items():
        avisos.append(
            {
                "tipo": "bloqueado",
                "usuario": nombres.get(uid, uid),
                "usuario_id": uid,
                "valor": 1,
                "umbral": 0,
                "detalle": (f.get("motivo") or "sin motivo")[:120],
                "desde": f.get("desde"),
                "auto": bool(f.get("auto")),
            }
        )
    return avisos[:25]


def ia_limite_sembrar():
    """Carga del registro los contadores del último día (un reinicio no
    debe regalar cuota). Se llama una vez al arrancar."""
    try:
        from datetime import datetime

        with open(ARCHIVO_USO_IA, "r", encoding="utf-8") as f:
            for l in f:
                try:
                    d = json.loads(l)
                except Exception:
                    continue
                uid = d.get("usuario_id")
                ep = float(d.get("epoch") or 0)
                if not uid or not ep or time.time() - ep > 86400:
                    continue
                with _IA_CONTEO_LOCK:
                    _IA_CONTEO.setdefault(uid, []).append(ep)
    except Exception:
        pass


# Registro de actividad del núcleo IA (mismos campos y misma redacción de
# secretos que siempre; la ruta la decide SkateDS).
_USO_REGISTRO = nucleo_ia.RegistroUso(ARCHIVO_USO_IA)


def uso_registrar(
    proveedor,
    modelo,
    ok,
    error,
    prompt_len,
    usuario="",
    usuario_id="",
    rol="",
    funcion="general",
    tarea="",
    proveedor_pedido="",
    duracion=None,
    tokens=None,
    resultado="",
    motivo="",
    prompt="",
    reintentos=0,
):
    """Una línea en uso_ia.jsonl con todo lo que hace falta para investigar.

    Campos: quién, cuándo, función, proveedor pedido y usado, modelo, tipo de
    operación, duración, resultado (ok/parcial/fallo/limite/bloqueado/
    rechazado), error, reintentos, tokens (los que dé el proveedor; None si no
    informa) y un RESUMEN AUDITABLE del prompt: su hash SHA-256 (primeros 16
    caracteres) y sus primeros 240 caracteres, con los posibles secretos
    tapados. El prompt entero NO se guarda: no hace falta para investigar un
    abuso y sería guardar documentos de usuarios sin motivo.

    Es retrocompatible: las líneas viejas, sin estos campos, siguen leyéndose
    (las estadísticas tratan la ausencia como «sin dato»)."""
    return _USO_REGISTRO.registrar(
        proveedor,
        modelo,
        ok,
        error,
        prompt_len,
        usuario=usuario,
        usuario_id=usuario_id,
        rol=rol,
        funcion=funcion,
        tarea=tarea,
        proveedor_pedido=proveedor_pedido,
        duracion=duracion,
        tokens=tokens,
        resultado=resultado,
        motivo=motivo,
        prompt=prompt,
        reintentos=reintentos,
    )


def _tokens_de(datos):
    """Tokens que informa el proveedor, o None si no informa.

    Devuelve {"in": n, "out": n, "total": n, "con_dato": True}. Cuando el
    proveedor no manda `usage` se devuelve None: un cero sería inventar una
    medida que no existe."""
    if not isinstance(datos, dict):
        return None
    u = datos.get("usage")
    if not isinstance(u, dict):
        return None
    ent = u.get("prompt_tokens", u.get("input_tokens"))
    sal = u.get("completion_tokens", u.get("output_tokens"))
    tot = u.get("total_tokens")
    if ent is None and sal is None and tot is None:
        return None
    ent = int(ent or 0)
    sal = int(sal or 0)
    return {"in": ent, "out": sal, "total": int(tot or (ent + sal)), "con_dato": True}


def uso_rotar(dias=90):
    """Deja en el registro solo los últimos `dias` días.

    Se llama al arrancar y cada 500 escrituras. Devuelve cuántas líneas se
    han quitado (0 si no había nada que quitar)."""
    corte = time.time() - max(1, int(dias or 90)) * 86400
    try:
        with open(ARCHIVO_USO_IA, "r", encoding="utf-8") as f:
            lineas = [json.loads(l) for l in f if l.strip()]
    except Exception:
        return 0
    fuera = [l for l in lineas if float(l.get("epoch") or 0) < corte and l.get("epoch")]
    if not fuera:
        return 0
    if uso_reescribir(
        [l for l in lineas if float(l.get("epoch") or 0) >= corte or not l.get("epoch")]
    ):
        return len(fuera)
    return 0


# ---------------- §8 Orquestador dinámico de modelos ----------------
#
# Cuatro piezas separadas a propósito, para poder probar cada una sola:
#
#   1. descubrimiento  — qué modelos hay AHORA (los de OpenCode, por su
#                        propio cliente oficial);
#   2. catálogo        — lo descubierto + Groq y Vireonix, que ya estaban;
#   3. selección       — el orden según la prioridad acordada;
#   4. ejecución       — probar en ese orden sin tirar lo ya conseguido.
#
# La auditoría NO es una pieza nueva: cada intento va a `uso_registrar`,
# que ya guardaba cada llamada en uso_ia.jsonl (y de ahí sale
# /api/admin/uso). Tampoco se toca la llamada a Groq ni la de Vireonix.
#
# Lo que aquí NO se hace:
#   - no se guarda ninguna credencial de OpenCode: las tiene y resuelve su
#     propio cliente, así que esta app solo lo invoca;
#   - no se escribe a mano ninguna lista de modelos (cambian; si el
#     descubrimiento falla, el catálogo sale VACÍO y se dice el motivo);
#   - no se le cuenta al usuario ningún error técnico: él ve «Modelos
#     utilizados: …» o el texto de aviso que tenga configurado, y el
#     motivo real queda en uso_ia.jsonl.

# Segundos que un catálogo descubierto sigue valiendo sin volver a mirarlo.
OPENCODE_TTL = 600
OPENCODE_CACHE = {"t": 0.0, "ok": False, "origen": "", "modelos": [], "error": ""}
# Si un modelo de OpenCode falla, se anota y no se vuelve a probar en un
# rato: así algo que está caído no se paga con unos segundos en CADA
# llamada. Se anota POR MODELO, no por fuente, porque el 2026-10-05 se vio
# que la restricción de su tier gratuito es de unos modelos concretos: uno
# contesta y otro da «solo se usa desde dentro de OpenCode». Apagar la
# fuente entera por eso sería tirar modelos que funcionan. Solo cuando
# FALLAN TRES modelos distintos seguidos se concluye que el problema es de
# la fuente y se apaga esta («t»), que es lo que se consulta antes.
OPENCODE_FALLO = {"t": 0.0, "motivo": "", "modelos": {}}

# ─────── §8b Cortacircuitos COMÚN de fuentes de IA ───────
#
# Hasta ahora solo OpenCode tenía cortacircuito (OPENCODE_FALLO, arriba);
# Groq y Vireonix se insistía en CADA llamada aunque su error fuera
# claramente permanente (una clave rechazada no se arregla reintentando).
# Este estado es POR FUENTE y se llena desde el resultado de cada llamada:
#
#   clase      → pausa prudente (configurable en config.json, clave
#                «ia_pausas»); NADA se inventa: si el proveedor dice
#                Retry-After, manda él.
#     auth     → 401/403: la credencial no vale. Pausa LARGA
#                (600 s por defecto): reintentar antes no arregla nada.
#     cuota    → 429: se respeta Retry-After si viene (segundos); si no,
#                60 s. No se confunde con auth.
#     modelo   → 404/410: el modelo ya no existe o se retiró. Pausa CORTA
#                (120 s): el catálogo puede arreglarse solo.
#     servidor → 5xx: caída temporal del proveedor. Pausa CORTA (90 s).
#     red      → timeout, DNS, conexión: pausa CORTA (90 s).
#
# La recuperación es AUTOMÁTICA: la pausa caduca y la fuente vuelve a
# participar en la selección sin intervención. Un éxito limpia todo.
# El administrador ve el estado y el momento aproximado de recuperación
# en /api/admin/ia/fuentes, y puede apagar una fuente a mano con
# config.json («ia.fuentes_off») sin tocar el orquestador.

IA_PAUSAS_DEFECTO = {"auth": 600, "cuota": 60, "modelo": 120, "servidor": 90, "red": 90}
IA_FUENTES_ESTADO = {}  # fuente → {"pausa_hasta", "clase", "motivo",
#            "detalle", "retry_after", "ultimo_ok",
#            "ultima_comprobacion", "aviso_dado"}


def _ia_pausas_config():
    """Las pausas configuradas, con los valores por defecto prudentes."""
    try:
        extra = (config_leer().get("ia") or {}).get("pausas") or {}
    except Exception:
        extra = {}
    pausas = dict(IA_PAUSAS_DEFECTO)
    for k, v in (extra or {}).items():
        if k in pausas:
            try:
                pausas[k] = max(5, min(86400, int(v)))
            except (TypeError, ValueError):
                pass
    return pausas


# Gestor de cortacircuitos del núcleo IA (NucleoIA 0.1.1, incorporado en
# nucleo_ia/ con manifiesto _origen.json). OJO: el almacén ES
# IA_FUENTES_ESTADO — el mismo objeto dict que siguen leyendo, mutando y
# vaciando el resto del fichero (estado de administración, el pop("groq")
# de la ruta de administradores y las pruebas de verificar.py).
IA_GESTOR = nucleo_ia.GestorPausas(
    ruta_estado=ARCHIVO_IA_ESTADO,
    pausas_extra=lambda: _ia_pausas_config(),
    estado=IA_FUENTES_ESTADO,
)


def ia_estado_cargar():
    """Recupera cortacircuitos operativos al arrancar.

    Un estado corrupto o ilegible se descarta: es mejor volver a intentar una
    vez que dejar el add-on sin arrancar por un JSON dañado. Las pausas ya
    caducadas se descartan al cargar.
    """
    IA_GESTOR.cargar()
    return IA_FUENTES_ESTADO


def ia_estado_guardar():
    """Guarda estado operativo, nunca credenciales, con permisos 0600."""
    IA_GESTOR.guardar()


ia_estado_cargar()


def ia_clasificar_http(codigo, detalle=""):
    """(clase, motivo_corto) desde el código HTTP. Sin inventar nada."""
    return nucleo_ia.clasificar_http(codigo, detalle)


# Proveedores a los que SkateDS llama SIN credencial propia (Vireonix se usa
# sin clave a propósito). Para ellos un 401/403 NO es un problema de
# autenticación NUESTRA: es el proveedor rechazando la petición.
IA_SIN_CREDENCIAL = ("vireonix", "opencode")


def ia_clasificar_http_proveedor(proveedor, codigo, detalle=""):
    """(clase, motivo) teniendo en cuenta si el proveedor lleva credencial.

    Antes un 403 de Vireonix se clasificaba como «auth» («la credencial fue
    rechazada») y el panel acusaba a una clave que no existe. Con credencial
    que rechazar (Groq, NVIDIA, FreeLLMAPI) sigue siendo `auth`; sin ella, es
    el proveedor rechazando la petición y se dice tal cual.
    """
    clase, motivo = ia_clasificar_http(codigo, detalle)
    if clase == "auth" and str(proveedor or "") in IA_SIN_CREDENCIAL:
        return "proveedor", (
            "el proveedor rechazó la petición (HTTP %s); "
            "no usa credencial propia" % codigo
        )
    return clase, motivo


def ia_fuentes_off():
    """Fuentes apagadas A MANO por el administrador (config.json)."""
    try:
        lista = (config_leer().get("ia") or {}).get("fuentes_off") or []
        return set(str(f) for f in lista if f)
    except Exception:
        return set()


def ia_estado(fuente):
    """Copia del estado de una fuente (o un estado limpio si nunca falló)."""
    return IA_GESTOR.estado(fuente)


def ia_fuente_caida(fuente):
    """(caída?, motivo para el catálogo) — la pausa caduca sola."""
    return IA_GESTOR.fuente_caida(fuente)


def ia_anotar_fallo(fuente, clase, motivo, retry_after=None, detalle=""):
    """Apunta un fallo clasificado y pone la pausa que toque.

    El aviso repetitivo se evita aquí: si la fuente ya estaba pausada por
    la MISMA clase y motivo, no se re-arma el reloj (la pausa que corre es
    la de la primera vez). Sólo un motivo NUEVO re-arma.
    """
    IA_GESTOR.anotar_fallo(fuente, clase, motivo, retry_after, detalle)
    # Como siempre: no devuelve nada (el gestor devuelve si re-armó, que
    # aquí no se usa — no se cambia el contrato de esta función).


def ia_anotar_ok(fuente, latencia=None):
    """Éxito: la fuente queda limpia y con su fecha de último acierto."""
    IA_GESTOR.anotar_ok(fuente, latencia)


def ia_modelo_para(funcion, proveedor="freellmapi"):
    """El modelo asignado a una función desde «Gestión de IA» (Admin).

    Se guarda en la configuración de SkateDS (`ia.flm_modelos`), no en el
    router: así cada aplicación elige las suyas sin afectar a las demás.
    Si no hay asignación, se devuelve None y el llamante usa su modelo de
    siempre («auto»).
    """
    try:
        mapa = (config_leer().get("ia") or {}).get("flm_modelos") or {}
        return str(mapa.get(str(funcion or "")) or "").strip() or None
    except Exception:
        return None


def ia_freellmapi_base():
    """URL base del router local de FreeLLMAPI (configurable en config.json
    con «ia.freellmapi_url»). Por defecto su puerto documentado: 3001."""
    try:
        url = (config_leer().get("ia") or {}).get("freellmapi_url") or ""
    except Exception:
        url = ""
    return (url or "http://127.0.0.1:3001/v1/chat/completions").strip()


def ia_freellmapi_raiz():
    """Raíz del router (…:3001) derivada de «ia.freellmapi_url».

    La configuración guarda la URL COMPLETA de generación
    (…/v1/chat/completions), que es la que se usa para el POST; pero el
    catálogo y la prueba de clave viven en la raíz del router (…/v1/models).
    Sin este cálculo, «base + /v1/models» apuntaba a
    …/completions/v1/models (404) y el monitor declaraba «router no
    disponible» con el router en marcha. Comprobado contra FreeLLMAPI
    0.16.11."""
    base = ia_freellmapi_base().rstrip("/")
    for sufijo in (
        "/v1/chat/completions",
        "/chat/completions",
        "/v1/completions",
        "/completions",
    ):
        if base.endswith(sufijo):
            return base[: -len(sufijo)]
    return base


def ia_capacidad(modelo):
    """Capacidad REAL según lo que el nombre declara (Groq no publica
    capacidades en /models): whisper = transcripción de audio, TTS/orpheus
    = voz sintética, guard/safeguard = moderación. El resto, chat/texto.
    No se atribuye a nadie separación de fuentes ni generación musical."""
    return nucleo_ia.capacidad(modelo)


def ia_ultima_generacion():
    """Última generación OK real por fuente, del registro de uso. Sirve
    para mostrar historia sin dar por operativo a nadie."""
    out = {}
    try:
        with open(_d("uso_ia.jsonl"), "r", encoding="utf-8") as f:
            for linea in f:
                try:
                    r = json.loads(linea)
                except ValueError:
                    continue
                prov = str(r.get("proveedor") or "")
                ts = str(r.get("ts") or "")
                if prov and ts and r.get("ok"):
                    if prov not in out or ts > out[prov]:
                        out[prov] = ts
    except OSError:
        pass
    return out


def ia_freellmapi_token():
    """El token unificado de FreeLLMAPI, SOLO del servidor (como la clave
    de Groq). El fichero va en NUNCA_SERVIR: nunca sale por HTTP."""
    try:
        with open(_d("freellmapi.token"), "r", encoding="utf-8") as f:
            return f.read().strip()
    except (OSError, ValueError):
        return ""


def ia_freellmapi_motivo():
    """Por qué no hay catálogo de FreeLLMAPI, diciendo la verdad.

    El panel antes decía «router no disponible en <url>» incluso cuando todavía
    no se había intentado conectar (faltaba el token), que es lo que ocurría en
    producción: el mensaje culpaba al router de un problema de credencial.
    """
    if not ia_freellmapi_token():
        return "sin token de FreeLLMAPI (falta freellmapi.token)"
    if not ia_freellmapi_raiz():
        return "sin URL de FreeLLMAPI configurada (ia.freellmapi_url)"
    return "router no disponible en " + ia_freellmapi_base()


# ¿Puede FreeLLMAPI servir de verdad, o solo está en marcha? Cache de 5
# minutos: cada comprobación es un login contra el router, igual que el
# catálogo.
FLM_SERVICIO_CACHE = {"t": 0.0, "estado": "", "motivo": "", "claves": 0}
FLM_SERVICIO_CACHE_S = 300


def ia_freellmapi_puede_servir(forzar=False):
    """`{estado, motivo, claves}`: si FreeLLMAPI puede GENERAR, no solo responder.

    «Estar en marcha» y «poder servir» no son lo mismo, y confundirlos hacía
    que el panel mintiera: con el token puesto pero **cero claves de
    proveedor**, el router responde, su catálogo público tiene cientos de
    modelos y sin embargo toda generación falla. Por eso `disponible` no puede
    mirar solo si el token existe.

    La señal honesta la da el propio router por su API de administración: el
    número de claves de proveedor que tiene. Tres estados, porque «no puede
    servir» y «no he podido comprobarlo» son cosas distintas:

      sirve      → tiene al menos una clave de proveedor
      no_sirve   → comprobado, y tiene cero claves
      desconocido→ no se pudo comprobar (router caído, sin credenciales…)

    En `desconocido` no se afirma nada: el llamador decide, y el motivo dice
    por qué no se pudo comprobar.
    """
    global FLM_SERVICIO_CACHE
    ahora = time.time()
    if (
        not forzar
        and FLM_SERVICIO_CACHE["t"]
        and ahora - FLM_SERVICIO_CACHE["t"] < FLM_SERVICIO_CACHE_S
    ):
        return dict(FLM_SERVICIO_CACHE)
    if not ia_freellmapi_token():
        r = {
            "estado": "no_sirve",
            "motivo": _msg("ia_sin_freellm"),
            "claves": 0,
        }
        FLM_SERVICIO_CACHE = dict(r, t=ahora)
        return r
    try:
        import flm_admin

        est = flm_admin.AdminFLM().proveedores_estado()
    except Exception as e:
        r = {
            "estado": "desconocido",
            "motivo": _msg("ad_router_no", "", str(e)[:80]),
            "claves": 0,
        }
        FLM_SERVICIO_CACHE = dict(r, t=ahora)
        return r
    if not est.get("ok"):
        r = {
            "estado": "desconocido",
            "motivo": est.get("error") or "el router no informa de sus claves",
            "claves": 0,
        }
        FLM_SERVICIO_CACHE = dict(r, t=ahora)
        return r
    claves = sum(int(p.get("claves") or 0) for p in est.get("proveedores") or [])
    if claves <= 0:
        r = {
            "estado": "no_sirve",
            "motivo": _msg("ia_router_sin_claves"),
            "claves": 0,
        }
    else:
        r = {"estado": "sirve", "motivo": "", "claves": claves}
    FLM_SERVICIO_CACHE = dict(r, t=ahora)
    return r


IA_FLM_CATALOGO = {"t": 0.0, "modelos": []}


def ia_freellmapi_modelos():
    """Catálogo DINÁMICO del router FreeLLMAPI (los modelos que ofrezca en
    cada momento), cacheado 5 minutos para no martillearlo.

    Endpoints probados, en este orden (OpenAI-compatible estándar):
      1. GET <base>/v1/models
      2. GET <base>/models
    Si el router no está en marcha o no responde, devuelve [] — y así se
    declara, sin inventar modelos. No presupone /v1/models: lo comprueba."""
    ahora = time.time()
    if ahora - (IA_FLM_CATALOGO.get("t") or 0) < 300:
        return list(IA_FLM_CATALOGO.get("modelos") or [])
    token = ia_freellmapi_token()
    base = ia_freellmapi_raiz()
    if not token or not base:
        IA_FLM_CATALOGO.update({"t": ahora, "modelos": []})
        return []
    salida = []
    for camino in ("/v1/models", "/models"):
        try:
            peticion = urllib.request.Request(
                base + camino,
                headers={
                    "Authorization": "Bearer " + token,
                    "Accept": "application/json",
                    "User-Agent": "SkateDS-IA/1.3",
                },
            )
            with urllib.request.urlopen(
                peticion,
                timeout=6,
                context=_SSL,
            ) as resp:
                datos = json.loads(resp.read().decode("utf-8"))
            lista = datos.get("data") if isinstance(datos, dict) else datos
            for x in lista or []:
                mid = (
                    (x.get("id") or x.get("name") or "")
                    if isinstance(x, dict)
                    else str(x)
                )
                if mid:
                    salida.append(str(mid))
            if salida:
                break
        except (
            urllib.error.HTTPError,
            urllib.error.URLError,
            socket.timeout,
            ValueError,
            OSError,
        ):
            continue
    if salida:
        IA_FLM_CATALOGO.update(
            {"t": ahora, "modelos": salida, "ultimos": salida, "ultimos_t": ahora}
        )
    else:
        # Router caído o sin respuesta: la lista VIVA queda vacía, pero el
        # último catálogo bueno se conserva para poder decir «esto es lo
        # que había, y cuándo» — nunca presentarlo como estado actual.
        IA_FLM_CATALOGO.update({"t": ahora, "modelos": []})
    return salida


def ia_freellmapi_ultimos():
    """El último catálogo de FreeLLMAPI que el router llegó a anunciar.

    Devuelve (modelos, fecha «AAAA-MM-DD HH:MM») — la lista vacía si
    nunca respondió. Es HISTÓRICO: no significa que sigan ahí."""
    ult = list(IA_FLM_CATALOGO.get("ultimos") or [])
    ts = IA_FLM_CATALOGO.get("ultimos_t") or 0
    fecha = datetime.datetime.fromtimestamp(ts).strftime("%Y-%m-%d %H:%M") if ts else ""
    return ult, fecha


def _clave_groq_hay():
    """¿Hay clave de Groq en disco? (presencia, nunca el valor)."""
    try:
        with open(ARCHIVO_IA_GROQ, "r", encoding="utf-8") as f:
            return bool(f.read().strip())
    except (OSError, ValueError):
        return False


def _clave_nvidia_hay():
    """¿Hay clave de NVIDIA en disco? (presencia, nunca el valor)."""
    try:
        with open(ARCHIVO_IA_NVIDIA, "r", encoding="utf-8") as f:
            return bool(f.read().strip())
    except (OSError, ValueError):
        return False


def _clave_runcomputer_hay():
    """¿Hay clave de Runcomputer en disco? (presencia, nunca el valor)."""
    return bool(_clave_runcomputer())


def _clave_freeinference():
    """Clave de FreeInference (solo en datos/, 0600). Nunca sale por respuesta."""
    try:
        with open(ARCHIVO_IA_FREEINFERENCE, "r", encoding="utf-8") as f:
            return f.read().strip()
    except (OSError, ValueError):
        return ""


def _clave_freeinference_hay():
    """¿Hay clave de FreeInference en disco? (presencia, nunca el valor)."""
    return bool(_clave_freeinference())


def ia_comprobar_credencial(fuente):
    """Comprobación de coste CERO de la credencial de una fuente.

    Groq: GET /v1/models con la clave (no consume tokens). FreeLLMAPI:
    GET /v1/models local con su token. NVIDIA: GET /v1/models igual que
    Groq (OJO: una clave falsa contesta 200 con la lista VACÍA, así que
    no basta con mirar el código: hay que mirar que haya modelos).
    Vireonix no tiene vía barata y OpenCode no lleva credencial nuestra:
    ahí la comprobación es el descubrimiento de catálogo que ya existe.
    Devuelve (ok, clase, motivo) y deja anotado el estado.
    """
    ahora = time.time()
    if fuente == "groq":
        clave = ""
        try:
            with open(ARCHIVO_IA_GROQ, "r", encoding="utf-8") as f:
                clave = f.read().strip()
        except (OSError, ValueError):
            pass
        if not clave:
            ia_anotar_fallo("groq", "auth", "no hay clave de Groq (falta ia_groq.key)")
            return False, "auth", "sin clave configurada"
        try:
            req = urllib.request.Request(
                "https://api.groq.com/openai/v1/models",
                headers={
                    "Authorization": "Bearer " + clave,
                    "User-Agent": "SkateDS-IA/1.3",
                },
            )
            with urllib.request.urlopen(
                req,
                timeout=15,
                context=_SSL,
            ) as resp:
                json.loads(resp.read().decode("utf-8"))
            ia_anotar_ok("groq")
            return True, "", "clave válida"
        except urllib.error.HTTPError as e:
            clase, motivo = ia_clasificar_http(e.code)
            ia_anotar_fallo("groq", clase, motivo, _retry_de(e), str(e)[:200])
            return False, clase, motivo
        except Exception as e:
            ia_anotar_fallo("groq", "red", "sin respuesta de Groq", None, str(e)[:200])
            return False, "red", str(e)[:200]
    if fuente == "freellmapi":
        url_base = ia_freellmapi_base()
        token = ia_freellmapi_token()
        if not token:
            ia_anotar_fallo(
                "freellmapi",
                "auth",
                "no hay token de FreeLLMAPI (falta freellmapi.token)",
            )
            return False, "auth", "sin token configurado"
        try:
            req = urllib.request.Request(
                ia_freellmapi_raiz() + "/v1/models",
                headers={
                    "Authorization": "Bearer " + token,
                    "User-Agent": "SkateDS-IA/1.3",
                },
            )
            with urllib.request.urlopen(req, timeout=8, context=_SSL) as resp:
                json.loads(resp.read().decode("utf-8"))
            ia_anotar_ok("freellmapi")
            return True, "", "router local responde y el token vale"
        except urllib.error.HTTPError as e:
            clase, motivo = ia_clasificar_http(e.code)
            ia_anotar_fallo("freellmapi", clase, motivo, _retry_de(e), str(e)[:200])
            return False, clase, motivo
        except Exception as e:
            ia_anotar_fallo(
                "freellmapi",
                "red",
                "FreeLLMAPI no responde en " + url_base,
                None,
                str(e)[:200],
            )
            return False, "red", str(e)[:200]
    if fuente == "nvidia":
        clave = ""
        try:
            with open(ARCHIVO_IA_NVIDIA, "r", encoding="utf-8") as f:
                clave = f.read().strip()
        except (OSError, ValueError):
            pass
        if not clave:
            ia_anotar_fallo(
                "nvidia", "auth", "no hay clave de NVIDIA (falta ia_nvidia.key)"
            )
            return False, "auth", "sin clave configurada"
        try:
            # El catálogo (/v1/models) es PÚBLICO: responde 200 con la lista
            # completa INCLUSO con una clave inválida (comprobado contra el
            # servicio real el 11 nov 2026: con clave falsa devuelve 84
            # modelos y HTTP 200). Por eso listar modelos NO dice si la
            # credencial vale. Lo que la distingue es una llamada de chat:
            # con la clave buena responde 200 y con una falsa, 401. Una sola
            # llamada, con max_tokens 1, para no gastar nada.
            cuerpo = json.dumps(
                {
                    "model": NVIDIA_MODELO,
                    "messages": [{"role": "user", "content": "ok"}],
                    "max_tokens": 1,
                }
            ).encode("utf-8")
            req = urllib.request.Request(
                NVIDIA_URL,
                data=cuerpo,
                headers={
                    "Authorization": "Bearer " + clave,
                    "Content-Type": "application/json",
                    "User-Agent": "SkateDS-IA/1.3",
                },
            )
            with urllib.request.urlopen(req, timeout=30, context=_SSL) as resp:
                resp.read()
            ia_anotar_ok("nvidia")
            desc = descubrir_nvidia(forzar=True)
            return (
                True,
                "",
                (
                    "credencial válida (%d modelos en el catálogo)"
                    % len(desc.get("modelos") or [])
                ),
            )
        except urllib.error.HTTPError as e:
            clase, motivo = ia_clasificar_http(e.code)
            ia_anotar_fallo("nvidia", clase, motivo, _retry_de(e), str(e)[:200])
            return False, clase, motivo
        except Exception as e:
            ia_anotar_fallo(
                "nvidia", "red", "sin respuesta de NVIDIA", None, str(e)[:200]
            )
            return False, "red", str(e)[:200]
    if fuente == "runcomputer":
        clave = _clave_runcomputer()
        if not clave:
            ia_anotar_fallo(
                "runcomputer",
                "auth",
                "no hay clave de Runcomputer (falta ia_runcomputer.key)",
            )
            return False, "auth", "sin clave configurada"
        try:
            # GET /v1/models no gasta tokens. Con clave válida devuelve 61
            # modelos (medido dic 2026); con una falsa, 401.
            req = urllib.request.Request(
                "https://api.runcomputer.id/v1/models",
                headers={
                    "Authorization": "Bearer " + clave,
                    "Accept": "application/json",
                    "User-Agent": "SkateDS-IA/1.3",
                },
            )
            with urllib.request.urlopen(req, timeout=15, context=_SSL) as resp:
                datos = json.loads(resp.read().decode("utf-8"))
            ids = [str(x.get("id") or "") for x in (datos.get("data") or [])]
            ids = [i for i in ids if i]
            if not ids:
                ia_anotar_fallo(
                    "runcomputer",
                    "auth",
                    "el catálogo de Runcomputer llegó vacío (clave no válida)",
                )
                return False, "auth", "catálogo vacío: clave no válida"
            ia_anotar_ok("runcomputer")
            return True, "", "credencial válida (%d modelos en el catálogo)" % len(ids)
        except urllib.error.HTTPError as e:
            clase, motivo = ia_clasificar_http(e.code)
            ia_anotar_fallo("runcomputer", clase, motivo, _retry_de(e), str(e)[:200])
            return False, clase, motivo
        except Exception as e:
            ia_anotar_fallo(
                "runcomputer",
                "red",
                "sin respuesta de Runcomputer",
                None,
                str(e)[:200],
            )
            return False, "red", str(e)[:200]
    if fuente == "freeinference":
        clave = _clave_freeinference()
        if not clave:
            ia_anotar_fallo(
                "freeinference",
                "auth",
                "no hay clave de FreeInference (falta ia_freeinference.key)",
            )
            return False, "auth", "sin clave configurada"
        try:
            # GET /v1/models no gasta cuota. El User-Agent de navegador es
            # OBLIGATORIO: con el de Python, Cloudflare corta con 403/1010.
            req = urllib.request.Request(
                "https://freeinference.org/v1/models",
                headers={
                    "Authorization": "Bearer " + clave,
                    "Accept": "application/json",
                    "User-Agent": FREEINFERENCE_UA,
                },
            )
            with urllib.request.urlopen(req, timeout=20, context=_SSL) as resp:
                datos = json.loads(resp.read().decode("utf-8"))
            ids = [str(x.get("id") or "") for x in (datos.get("data") or [])]
            ids = [i for i in ids if i]
            if not ids:
                ia_anotar_fallo(
                    "freeinference",
                    "auth",
                    "el catálogo llegó vacío (clave no válida)",
                )
                return False, "auth", "catálogo vacío: clave no válida"
            ia_anotar_ok("freeinference")
            return True, "", "credencial válida (%d modelos en el catálogo)" % len(ids)
        except urllib.error.HTTPError as e:
            clase, motivo = ia_clasificar_http(e.code)
            if e.code in (403, 1010):
                clase, motivo = "auth", "Cloudflare bloquea la petición (403)"
            ia_anotar_fallo("freeinference", clase, motivo, _retry_de(e), str(e)[:200])
            return False, clase, motivo
        except Exception as e:
            ia_anotar_fallo(
                "freeinference",
                "red",
                "sin respuesta de FreeInference",
                None,
                str(e)[:200],
            )
            return False, "red", str(e)[:200]
    return False, "", "esta fuente no tiene comprobación propia"


def _retry_de(excepcion):
    """Retry-After (segundos) de un HTTPError, si el proveedor lo trae."""
    try:
        valor = excepcion.headers.get("Retry-After") if excepcion.headers else None
        return float(valor) if valor else None
    except Exception:
        return None


# Contexto mínimo que se pide a cada tipo de tarea, en tokens. Es una
# POLÍTICA (no un dato de nadie): «reglamento» manda páginas enteras y
# «clasificacion» solo una etiqueta. Un modelo que no dice cuánto soporta
# no se descarta por esto: se pone detrás de los que sí lo dicen.
TAREAS_CONTEXTO = {
    "general": 0,
    "busqueda": 0,
    "clasificacion": 0,
    "recomendaciones": 0,
    "montaje": 4096,
    "coreografia": 4096,
    "analisis": 4096,
    "reescritura": 8192,
    "idea": 8192,
    "consolidacion": 8192,
    "explicacion": 8192,
    "reglamento": 16384,
}
# Última latencia medida por fuente (segundos). Sirve de desempate: no se
# opina sobre la velocidad, se apunta la que se ha visto.
ORQ_LATENCIA = {}


def opencode_binario():
    """El cliente oficial de OpenCode, si existe en ESTE equipo.

    Se mira primero en la carpeta de binarios del paquete (`skateds/bin/`, la
    misma donde vive `rclone`, que ya funciona en OuiHeberg) y después en el
    PATH, como en Linux. Así el mismo código vale para el contenedor y para un
    equipo de desarrollo. Si no está, no hay catálogo de OpenCode y aquí NO se
    rellena una lista a mano.
    """
    for nombre in ("opencode", "opencode-cli"):
        ruta = os.path.join(BASE, "bin", nombre)
        if os.path.isfile(ruta) and os.access(ruta, os.X_OK):
            return ruta
    for nombre in ("opencode", "opencode-cli"):
        ruta = shutil.which(nombre)
        if ruta:
            return ruta
    return ""


def _opencode_cli(argv, timeout=25):
    """Lanza el cliente de OpenCode SIN shell: (ok, salida, error).

    Sin `shell=True`: los argumentos van como lista, de modo que un prompt
    con comillas, acentos o `$` no puede interpretarse como una orden del
    sistema. La salida se corta a 200 kB por si algo se descontrola, y si
    el cliente no contesta a tiempo se devuelve el motivo en vez de
    quedarse colgada la llamada entera.

    La configuración (proveedores y credenciales) viaja en el paquete y se le
    indica al cliente con `OPENCODE_CONFIG`: así no depende de dónde esté la
    carpeta personal del proceso, que en un alojamiento no se controla.
    """
    entorno = dict(os.environ)
    cfg = os.path.join(BASE, "bin", "opencode-config", "opencode.json")
    if os.path.isfile(cfg):
        entorno["OPENCODE_CONFIG"] = cfg
    try:
        p = subprocess.run(argv, capture_output=True, timeout=timeout, env=entorno)
    except FileNotFoundError:
        return False, "", "no está el cliente de OpenCode"
    except subprocess.TimeoutExpired:
        return False, "", "el cliente de OpenCode no contestó a tiempo"
    except Exception as e:
        return False, "", str(e)[:200]
    salida = (p.stdout or b"")[:200000].decode("utf-8", "replace")
    if p.returncode != 0:
        detalle = (p.stderr or b"")[:200000].decode("utf-8", "replace")
        return False, salida, (detalle or salida).strip()[:300]
    return True, salida, ""


def _opencode_normalizar(datos):
    """`Model.Info` de OpenCode → la forma común de este catálogo.

    Todos los campos salen de la propia respuesta: el coste del primer
    bloque decide si es gratuito (aquí NO se deduce del nombre del modelo),
    y lo que la fuente no diga queda como «no lo dice» (None o 0), nunca
    con un valor inventado.
    """
    modelos = []
    if not isinstance(datos, list):
        return modelos
    for m in datos:
        if not isinstance(m, dict):
            continue
        coste = m.get("cost")
        c0 = (
            coste[0]
            if isinstance(coste, list) and coste and isinstance(coste[0], dict)
            else {}
        )
        limite = m.get("limit") if isinstance(m.get("limit"), dict) else {}
        caps = m.get("capabilities") if isinstance(m.get("capabilities"), dict) else {}
        tiempo = m.get("time") if isinstance(m.get("time"), dict) else {}
        gratis = None
        if "input" in c0 and "output" in c0:
            gratis = c0.get("input") == 0 and c0.get("output") == 0
        modelos.append(
            {
                "fuente": "opencode",
                "id": str(m.get("id") or "")[:120],
                "modelo": str(m.get("modelID") or m.get("id") or "")[:120],
                "proveedor": str(m.get("providerID") or "opencode")[:60],
                "nombre": str(m.get("name") or "")[:120],
                "gratuito": gratis,
                "estado": str(m.get("status") or "")[:20],
                "habilitado": bool(m.get("enabled", True)),
                "contexto": int(limite.get("context") or 0),
                "salida": int(limite.get("output") or 0),
                "herramientas": bool(caps.get("tools")),
                "lanzado": tiempo.get("released"),
                "motivo": "",
            }
        )
    return modelos


def descubrir_opencode(forzar=False, cabeceras=None):
    """Los modelos de OpenCode que hay AHORA, cacheados diez minutos.

    Mecanismo real (comprobado el 2026-10-05 en este Mac): su propio
    cliente, `opencode api GET /api/model`, que devuelve la lista oficial
    `Model.Info` con coste, contexto, estado y si está habilitado. Ese
    cliente es quien resuelve la autenticación, así que aquí no se guarda
    ninguna credencial suya. Si la lista detallada sale vacía, se intenta
    la otra vía oficial (`opencode models`), que solo da
    `proveedor/modelo`: esos modelos quedan con coste y contexto «no lo
    dice», no con ceros inventados.

    Sin cliente, o si algo falla: catálogo VACÍO con el motivo. Nunca una
    lista escrita a mano.
    """
    ahora = time.time()
    if not forzar and (ahora - OPENCODE_CACHE["t"]) < OPENCODE_TTL:
        return dict(OPENCODE_CACHE)
    binario = opencode_binario()
    if not binario:
        OPENCODE_CACHE.update(
            {
                "t": ahora,
                "ok": False,
                "origen": "sin-cliente",
                "modelos": [],
                "error": _msg("ia_sin_opencode", cabeceras),
            }
        )
        return dict(OPENCODE_CACHE)
    ok, salida, error = _opencode_cli(
        [binario, "api", "GET", "/api/model", "--param", "location[directory]=" + BASE],
        timeout=90,
    )
    modelos = []
    if ok:
        try:
            modelos = _opencode_normalizar(json.loads(salida).get("data"))
        except Exception:
            ok, error = False, "la respuesta del cliente no era JSON"
    if ok and not modelos:
        ok2, salida2, error2 = _opencode_cli([binario, "models"], timeout=60)
        if ok2:
            for linea in salida2.splitlines():
                linea = linea.strip()
                if "/" in linea and not linea.startswith("-"):
                    prov, mod = linea.split("/", 1)
                    modelos.append(
                        {
                            "fuente": "opencode",
                            "id": mod,
                            "modelo": mod,
                            "proveedor": prov[:60],
                            "nombre": mod,
                            "gratuito": None,
                            "estado": "",
                            "habilitado": True,
                            "contexto": 0,
                            "salida": 0,
                            "herramientas": False,
                            "lanzado": None,
                            "motivo": "",
                        }
                    )
        elif not modelos:
            ok, error = False, error or error2
    previos = OPENCODE_CACHE.get("modelos") or []
    previo_ok = OPENCODE_CACHE.get("ok") and previos
    extra = {}
    if not ok and previo_ok:
        extra = {
            "ultimosBuenos": list(previos),
            "desactualizadoDesde": datetime.datetime.fromtimestamp(
                OPENCODE_CACHE.get("t") or ahora
            ).strftime("%Y-%m-%d %H:%M"),
        }
    elif ok:
        extra = {"ultimosBuenos": [], "desactualizadoDesde": ""}
    OPENCODE_CACHE.update(
        {
            "t": ahora,
            "ok": bool(ok),
            "origen": "cliente" if ok else "error",
            "modelos": modelos,
            "error": "" if ok else (error or "sin catálogo"),
        }
    )
    OPENCODE_CACHE.update(extra)
    return dict(OPENCODE_CACHE)


def opencode_caido():
    """¿Ha fallado la FUENTE hace poco? Entonces no se vuelve a probar."""
    return (time.time() - OPENCODE_FALLO["t"]) < OPENCODE_TTL


def opencode_modelo_caido(modelo):
    """¿Ha fallado ESTE modelo hace poco? (se borra solo al caducar)."""
    if not modelo:
        return False
    datos = OPENCODE_FALLO["modelos"].get(modelo)
    if not datos:
        return False
    if (time.time() - datos.get("t", 0.0)) >= OPENCODE_TTL:
        OPENCODE_FALLO["modelos"].pop(modelo, None)
        return False
    return True


def opencode_anotar_fallo(motivo, modelo=""):
    """Apunta un fallo. Con tres modelos distintos se apaga la fuente."""
    ahora = time.time()
    texto = str(motivo or "")[:200]
    if not modelo:
        OPENCODE_FALLO.update({"t": ahora, "motivo": texto})
        return
    OPENCODE_FALLO["modelos"][modelo] = {"t": ahora, "motivo": texto}
    for k in [
        k
        for k, v in list(OPENCODE_FALLO["modelos"].items())
        if (ahora - v.get("t", 0.0)) >= OPENCODE_TTL
    ]:
        OPENCODE_FALLO["modelos"].pop(k, None)
    if len(OPENCODE_FALLO["modelos"]) >= 3:
        OPENCODE_FALLO.update({"t": ahora, "motivo": texto})


def opencode_reponer(modelo=""):
    """Ha contestado bien: se borra su nota de fallo (y la de la fuente)."""
    if modelo:
        OPENCODE_FALLO["modelos"].pop(modelo, None)
    OPENCODE_FALLO.update({"t": 0.0, "motivo": ""})


# Catálogo de NVIDIA descubierto de la API (no escrito a mano). Cache de 30
# minutos: la lista cambia poco y cada descubrimiento es una llamada con la
# credencial.
NVIDIA_CACHE = {"t": 0.0, "ok": False, "motivo": "", "modelos": []}
NVIDIA_CACHE_S = 1800


def _clave_nvidia():
    """Clave de NVIDIA (solo en datos/, 0600). Nunca sale por respuesta."""
    try:
        with open(ARCHIVO_IA_NVIDIA, "r", encoding="utf-8") as f:
            return f.read().strip()
    except (OSError, ValueError):
        return ""


def _clave_runcomputer():
    """Clave de Runcomputer (solo en datos/, 0600). Nunca sale por respuesta."""
    try:
        with open(ARCHIVO_IA_RUNCOMPUTER, "r", encoding="utf-8") as f:
            return f.read().strip()
    except (OSError, ValueError):
        return ""


def descubrir_nvidia(forzar=False, cabeceras=None):
    """Los modelos que la credencial de NVIDIA puede usar AHORA.

    Se pregunta a la API (`/v1/models`), no se deduce de ninguna lista fija:
    si NVIDIA añade o retira modelos, el catálogo se entera solo.

    Devuelve `{ok, motivo, modelos: [ids]}`.

    Sobre el coste: la API de NVIDIA **no declara** si un modelo es gratuito
    (los campos son id, object, created y owned_by). Por eso aquí no se
    concluye nada: los modelos descubiertos se marcan como «coste no
    declarado» y solo pasan a seleccionables los que el administrador haya
    autorizado expresamente en `ia.modelos_nvidia` (config). Así no se cambia
    a un modelo de pago sin permiso.
    """
    global NVIDIA_CACHE
    ahora = time.time()
    if (
        not forzar
        and NVIDIA_CACHE["modelos"]
        and ahora - NVIDIA_CACHE["t"] < NVIDIA_CACHE_S
    ):
        return dict(NVIDIA_CACHE)
    clave = _clave_nvidia()
    if not clave:
        NVIDIA_CACHE = {
            "t": ahora,
            "ok": False,
            "motivo": _msg("ia_sin_nvidia", cabeceras),
            "modelos": [],
        }
        return dict(NVIDIA_CACHE)
    try:
        req = urllib.request.Request(
            "https://integrate.api.nvidia.com/v1/models",
            headers={
                "Authorization": "Bearer " + clave,
                "Accept": "application/json",
                "User-Agent": "SkateDS-IA/1.3",
            },
        )
        with urllib.request.urlopen(req, timeout=20, context=_SSL) as r:
            datos = json.loads(r.read().decode("utf-8"))
        ids = [str(x.get("id") or "") for x in (datos.get("data") or [])]
        ids = [i for i in ids if i]
        if not ids:
            # Clave que no abre el catálogo: HTTP 200 con lista vacía.
            NVIDIA_CACHE = {
                "t": ahora,
                "ok": False,
                "motivo": _msg("ad_cred_no_cat", cabeceras),
                "modelos": [],
            }
            return dict(NVIDIA_CACHE)
        NVIDIA_CACHE = {"t": ahora, "ok": True, "motivo": "", "modelos": ids}
        return dict(NVIDIA_CACHE)
    except urllib.error.HTTPError as e:
        clase, motivo = ia_clasificar_http(e.code)
        NVIDIA_CACHE = {
            "t": ahora,
            "ok": False,
            "motivo": "%s (%s)" % (motivo, clase),
            "modelos": [],
        }
        return dict(NVIDIA_CACHE)
    except Exception as e:
        NVIDIA_CACHE = {
            "t": ahora,
            "ok": False,
            "motivo": _msg("ia_nvidia_resp", cabeceras) % str(e)[:80],
            "modelos": [],
        }
        return dict(NVIDIA_CACHE)


def candidatos_fijos():
    """Groq y Vireonix, que ya estaban y siguen exactamente igual.

    `gratuito: True` es lo que declara `js/motores/ia_proveedores.js` para
    los dos (declaración del proyecto, no deducción del nombre). Si a Groq
    le falta la clave en este equipo, se marca como NO disponible con su
    motivo, en lugar de gastar un intento en algo que ya se sabe que va a
    fallar; Vireonix no lleva clave.
    """
    clave = ""
    try:
        with open(ARCHIVO_IA_GROQ, "r", encoding="utf-8") as f:
            clave = f.read().strip()
    except (OSError, ValueError):
        clave = ""
    # FreeLLMAPI: disponible solo si puede GENERAR, no si solo responde. Con
    # el token puesto y cero claves de proveedor el router contesta y su
    # catálogo público tiene modelos, pero toda generación falla: marcarlo
    # como disponible en ese estado hacía que el panel diera por bueno un
    # router que no puede trabajar. Si no se puede COMPROBAR, no se afirma
    # que sirve, pero el motivo dice que está sin confirmar.
    servicio = ia_freellmapi_puede_servir()
    if servicio["estado"] == "sirve":
        flm_disponible, flm_motivo = True, ""
    elif servicio["estado"] == "no_sirve":
        flm_disponible, flm_motivo = False, servicio["motivo"]
    else:
        flm_disponible, flm_motivo = (
            False,
            "sin confirmar: "
            + (servicio["motivo"] or "no se pudo comprobar el router"),
        )
    catalogo_fijo = [
        {
            "fuente": "groq",
            "id": GROQ_MODELO,
            "modelo": GROQ_MODELO,
            "proveedor": "groq",
            "nombre": "Groq",
            "gratuito": True,
            "estado": "",
            "habilitado": True,
            "contexto": 0,
            "salida": 0,
            "herramientas": False,
            "lanzado": None,
            "disponible": bool(clave),
            "motivo": "" if clave else "sin clave de Groq (falta ia_groq.key)",
        },
        {
            "fuente": "vireonix",
            "id": "auto",
            "modelo": "auto",
            "proveedor": "vireonix",
            "nombre": "Vireonix",
            "gratuito": True,
            "estado": "",
            "habilitado": True,
            "contexto": 0,
            "salida": 0,
            "herramientas": False,
            "lanzado": None,
            "disponible": True,
            "motivo": "",
        },
        {
            "fuente": "freellmapi",
            "id": "auto",
            "modelo": "auto",
            "proveedor": "freellmapi",
            "nombre": "FreeLLMAPI",
            "gratuito": True,
            "estado": "",
            "habilitado": True,
            "contexto": 0,
            "salida": 0,
            "herramientas": False,
            "lanzado": None,
            "disponible": flm_disponible,
            "motivo": flm_motivo,
        },
        # Runcomputer (v15.20.39): SOLO sus dos modelos de coste 0 declarado.
        # `gratuito: True` es la declaración del proveedor (medido en su
        # página de precios); el orquestador puede elegirlos en «auto» sin
        # autorización extra, igual que Groq o Vireonix.
        {
            "fuente": "runcomputer",
            "id": RUNCOMPUTER_MODELO,
            "modelo": RUNCOMPUTER_MODELO,
            "proveedor": "runcomputer",
            "nombre": "Runcomputer",
            "gratuito": True,
            "estado": "",
            "habilitado": True,
            "contexto": 0,
            "salida": 0,
            "herramientas": False,
            "lanzado": None,
            "disponible": _clave_runcomputer_hay(),
            "motivo": ""
            if _clave_runcomputer_hay()
            else "sin clave de Runcomputer (falta ia_runcomputer.key)",
        },
        {
            "fuente": "runcomputer",
            "id": RUNCOMPUTER_MODELO_LARGO,
            "modelo": RUNCOMPUTER_MODELO_LARGO,
            "proveedor": "runcomputer",
            "nombre": "Runcomputer",
            "gratuito": True,
            "estado": "",
            "habilitado": True,
            "contexto": 4000000,
            "salida": 32768,
            "herramientas": False,
            "lanzado": None,
            "disponible": _clave_runcomputer_hay(),
            "motivo": ""
            if _clave_runcomputer_hay()
            else "sin clave de Runcomputer (falta ia_runcomputer.key)",
        },
        # FreeInference (v15.20.40): un único modelo, GLM-5.3 Flash. `gratuito`
        # es lo que deja al orquestador elegirlo en «auto»; la cuota de la
        # cuenta la controla el proveedor, no SkateDS.
        {
            "fuente": "freeinference",
            "id": FREEINFERENCE_MODELO,
            "modelo": FREEINFERENCE_MODELO,
            "proveedor": "freeinference",
            "nombre": "FreeInference",
            "gratuito": True,
            "estado": "",
            "habilitado": True,
            "contexto": 1000000,
            "salida": 131072,
            "herramientas": False,
            "lanzado": None,
            "disponible": _clave_freeinference_hay(),
            "motivo": ""
            if _clave_freeinference_hay()
            else "sin clave de FreeInference (falta ia_freeinference.key)",
        },
        # NVIDIA: NO es una lista fija. Se descubre de la API con la
        # credencial (`descubrir_nvidia`) y cada modelo entra con dos
        # marcos posibles: autorizado por el administrador (config
        # `ia.modelos_nvidia`) o recién descubierto. Los autorizados son
        # los que el orquestador puede elegir; los demás se ven en el
        # catálogo con su motivo, para que el administrador los autorice
        # si procede. El modelo que ya se venía usando (Step 5 Preview) se
        # mantiene siempre: es el que está dando servicio.
    ]
    catalogo_fijo.extend(_nvidia_candidatos())
    return catalogo_fijo


def _nvidia_candidatos():
    """Modelos de NVIDIA: descubiertos + autorización explícita del admin.

    `ia.modelos_nvidia` (lista de ids en config) es la autorización: solo esos
    se marcan `gratuito: True` y pueden salir en «auto». Un modelo descubierto
    y no autorizado queda con `gratuito: None` («coste no declarado»), que el
    orquestador NO elige: aquí no se pasa a un modelo de pago sin que el
    administrador lo haya autorizado.
    """
    desc = descubrir_nvidia()
    try:
        cfg = config_leer().get("ia") or {}
        vals = cfg.get("modelos_nvidia") or []
        if isinstance(vals, str):
            vals = [v.strip() for v in vals.split(",")]
        autorizados = [str(v).strip() for v in vals if str(v).strip()]
    except Exception:
        autorizados = []
    ids = list(desc.get("modelos") or [])
    # El modelo en uso se ve siempre, aunque la API no lo devuelva hoy.
    if NVIDIA_MODELO not in ids:
        ids.append(NVIDIA_MODELO)
    salida = []
    hay_clave = _clave_nvidia_hay()
    for mid in ids:
        gratuito = True if mid in autorizados else None
        if gratuito is True:
            motivo = ""
        elif not hay_clave:
            motivo = "sin clave de NVIDIA (falta ia_nvidia.key)"
        elif not desc.get("ok"):
            motivo = desc.get("motivo") or "catálogo no disponible"
        else:
            motivo = (
                "coste no declarado por NVIDIA: el administrador lo "
                "autoriza en ia.modelos_nvidia"
            )
        salida.append(
            {
                "fuente": "nvidia",
                "id": mid,
                "modelo": mid,
                "proveedor": "nvidia",
                "nombre": "NVIDIA",
                "gratuito": gratuito,
                "estado": "",
                "habilitado": True,
                "contexto": 0,
                "salida": 0,
                "herramientas": False,
                "lanzado": None,
                "disponible": bool(hay_clave) and gratuito is True,
                "motivo": motivo,
            }
        )
    return salida


def catalogo_modelos(caidos=()):
    """Todo lo que se puede pedir: OpenCode (dinámico) + los de siempre.

    Cada modelo sale de aquí con `disponible` y `motivo` ya resueltos con
    HECHOS: deshabilitado u obsoleto según su propio `estado`, de pago
    según su propio coste (aquí no se paga por un modelo), y caído si ha
    fallado hace poco. Lo que no está disponible sigue apareciendo en el
    catálogo (para poder mirarlo), pero la selección lo salta.

    La resolución es la del núcleo IA, en los dos modos que ya usaba
    SkateDS 15.14.1: los DESCUBIERTOS (OpenCode) se recalculan siempre con
    la cadena completa; los FIJOS (Groq/Vireonix/FreeLLMAPI/NVIDIA) traen
    su disponible/motivo de su proveedor y sólo se tocan por caída,
    apagado manual o pausa reciente.
    """
    caidos = set(caidos or ())
    apagadas = ia_fuentes_off()
    desc = descubrir_opencode()
    catalogo = nucleo_ia.aplicar_disponibilidad(
        [dict(m) for m in desc.get("modelos", [])],
        caidos=caidos,
        fuentes_off=apagadas,
        gestor_pausas=IA_GESTOR,
        motivo_modelo=lambda c: (
            "ha fallado hace poco: "
            + (
                OPENCODE_FALLO["modelos"].get(c.get("modelo", ""), {}).get("motivo")
                or "sin detalle"
            )
            if opencode_modelo_caido(c.get("modelo", ""))
            else ""
        ),
        motivo_fuente=lambda c: (
            "ahora no responde: " + (OPENCODE_FALLO["motivo"] or "sin detalle")
            if opencode_caido()
            else ""
        ),
    )
    catalogo.extend(
        nucleo_ia.aplicar_disponibilidad(
            [dict(c) for c in candidatos_fijos()],
            caidos=caidos,
            fuentes_off=apagadas,
            gestor_pausas=IA_GESTOR,
            pre_resueltos=True,
        )
    )
    return catalogo


def orquestador_puntuar(c, tarea):
    """La prioridad acordada, convertida en números para poder ordenar.

    1) gratuito  2) disponible  3) capaz  4) contexto  5) límites
    6) adecuación a la tarea  7) estabilidad; y la latencia medida como
    último desempate (la desconocida va delante: contra ella no hay nada
    en su contra).
    """
    return nucleo_ia.puntuar(
        c, tarea, tareas_contexto=TAREAS_CONTEXTO, latencias=ORQ_LATENCIA
    )


def orquestador_seleccionar(tarea, catalogo, caidos=()):
    """Los candidatos que se pueden probar, en el orden acordado.

    Fuera: lo caído, lo deshabilitado u obsoleto y lo que es de pago. El
    resto se ordena con `orquestador_puntuar`. El orden es ESTABLE, así
    que a igualdad se respeta el orden de entrada: cuando no hay OpenCode
    (la Raspberry), «auto» sigue siendo Groq → Vireonix, igual que siempre.
    """
    return nucleo_ia.seleccionar(
        tarea, catalogo, caidos, tareas_contexto=TAREAS_CONTEXTO, latencias=ORQ_LATENCIA
    )


def orquestador_estado(solicitud, tarea):
    """El estado de una tarea: lo pedido, lo conseguido y cada intento.

    Se conserva aunque se cambie de proveedor a mitad: eso es lo que
    impide perder trabajo.
    """
    return nucleo_ia.estado_tarea(solicitud, tarea)


def orquestador_consolidar(parcial, nuevo):
    """Une lo conseguido antes con lo nuevo SIN repetir nada.

    Contención (uno contiene al otro → el mayor), solape de línea (el
    segundo empezaba por lo que el primero acababa) y, por último,
    concatenación quitando las líneas que ya estaban.
    """
    return nucleo_ia.consolidar(parcial, nuevo)


def orquestador_ejecutar(
    estado, candidatos, llamar, registrar=None, latencias=None, max_intentos=4
):
    """Prueba los candidatos en orden hasta tener respuesta COMPLETA.

    - Si uno devuelve algo a medias, se guarda como parcial y se sigue con
      el siguiente: lo conseguido no se tira y al final se consolida.
    - Si un candidato REVIENTA (timeout, red, lo que sea), el intento
      queda registrado y se pasa al siguiente: una excepción nunca corta
      la tarea.
    - `llamar` se inyecta: esta función no sabe de Groq, de OpenCode ni de
      red, y por eso se puede probar sin servicios de fuera.
    Devuelve el mismo estado.
    """
    for c in list(candidatos)[: max(1, int(max_intentos or 1))]:
        etiqueta = "%s · %s" % (c.get("fuente", ""), c.get("modelo", ""))
        inicio = time.time()
        try:
            r = llamar(c) or {}
        except Exception as e:
            r = {
                "ok": False,
                "texto": "",
                "modelo": "",
                "error": str(e)[:300],
                "parcial": False,
            }
        if latencias is not None:
            try:
                latencias[c.get("fuente", "")] = round(time.time() - inicio, 3)
            except Exception:
                pass
        texto = str(r.get("texto") or "")
        intento = {
            "fuente": c.get("fuente", ""),
            "modelo": str(r.get("modelo") or c.get("modelo") or ""),
            "ok": bool(r.get("ok")),
            "parcial": bool(r.get("parcial")),
            "error": str(r.get("error") or "")[:300],
            "etiqueta": etiqueta,
        }
        estado["intentos"].append(intento)
        if callable(registrar):
            try:
                registrar(c, r, intento)
            except Exception:
                pass
        if texto.strip():
            estado["parcial"] = orquestador_consolidar(estado["parcial"], texto)
            estado["ruta"].append(etiqueta)
        if r.get("ok") and texto.strip() and not r.get("parcial"):
            # Si hay respuesta COMPLETA, se devuelve ESA respuesta. Los
            # parciales anteriores se conservan para el fallo total, pero no se
            # pegan delante de una respuesta completa: sería presentar trabajo
            # incompleto como si fuera la solución final.
            estado["resultado"] = texto
            return estado
    return estado


def orquestador_error_amable():
    """El aviso que ve la persona. Nunca un 429, un token ni un rastro."""
    try:
        texto = config_leer().get("texto_ia_fallo") or ""
    except Exception:
        texto = ""
    return texto or (
        "La IA no está disponible ahora mismo; la app sigue "
        "funcionando con sus criterios propios."
    )


# ---------------- solicitudes Pro y emails SMTP ----------------


def pro_leer():
    try:
        with open(ARCHIVO_PRO, "r", encoding="utf-8") as f:
            d = json.load(f)
        lista = d.get("solicitudes", []) if isinstance(d, dict) else []
    except Exception:
        return []
    if [_migrar_registro_clave(s) for s in lista if isinstance(s, dict)].count(True):
        try:
            pro_guardar(lista)
        except Exception:
            pass
    return lista


def pro_guardar(lista):
    # Igual que las claves: lleva datos de pago, así que 0600 y escritura
    # atómica. Antes se quedaba en 0644, legible por cualquiera en la máquina.
    _json_seguro(ARCHIVO_PRO, {"solicitudes": lista})


def mis_proyectos_leer():
    try:
        with open(ARCHIVO_MIS_PROYECTOS, "r", encoding="utf-8") as f:
            d = json.load(f)
        return d.get("proyectos", []) if isinstance(d, dict) else []
    except Exception:
        return []


def mis_proyectos_guardar(lista):
    tmp = ARCHIVO_MIS_PROYECTOS + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump({"proyectos": lista}, f, ensure_ascii=False, indent=1)
    try:
        os.chmod(tmp, 0o600)
    except OSError:
        pass
    os.replace(tmp, ARCHIVO_MIS_PROYECTOS)


def mis_proyectos_de(usuario):
    """Los proyectos de UNA persona. Nunca se mezclan entre usuarios."""
    return [
        x
        for x in mis_proyectos_leer()
        if str(x.get("usuario") or "") == str(usuario or "")
    ]


# ---------------- Audio de proyectos asociado a cuenta ----------------
#
# El audio de la app vive en el navegador (IndexedDB). Para poder recuperar un
# proyecto en otro dispositivo hace falta una copia REMOTA, pero sin aprender un
# segundo sistema de proyectos: aquí sólo se guardan los binarios y su relación
# `cuenta -> proyecto -> tema`. El nombre del fichero lo genera el servidor;
# nunca se usa como credencial ni se expone por la API.


def _audio_nube_leer():
    try:
        with open(ARCHIVO_AUDIO_NUBE, "r", encoding="utf-8") as f:
            d = json.load(f)
    except Exception:
        d = {}
    if not isinstance(d, dict):
        d = {}
    if not isinstance(d.get("usuarios"), dict):
        d["usuarios"] = {}
    return d


def _audio_nube_guardar(d):
    try:
        os.makedirs(RUTA_AUDIO_NUBE, exist_ok=True)
        try:
            os.chmod(RUTA_AUDIO_NUBE, 0o700)
        except OSError:
            pass
    except OSError:
        pass
    tmp = ARCHIVO_AUDIO_NUBE + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(d, f, ensure_ascii=False, indent=1)
    try:
        os.chmod(tmp, 0o600)
    except OSError:
        pass
    os.replace(tmp, ARCHIVO_AUDIO_NUBE)


def _audio_nube_ruta(file_id):
    """Ruta interna. No depende de datos del cliente."""
    return os.path.join(RUTA_AUDIO_NUBE, file_id)


def _audio_nube_publicar(meta):
    """Vista pública de un audio. Nunca incluye rutas ni dueño ajeno."""
    return {
        "id": meta.get("id", ""),
        "proyecto": meta.get("proyecto", ""),
        "audio": meta.get("audio", ""),
        "nombre": meta.get("nombre", ""),
        "tipo": meta.get("tipo", ""),
        "bytes": int(meta.get("bytes") or 0),
        "sha256": meta.get("sha256", ""),
        "subido": meta.get("subido", ""),
    }


def _audio_nube_borrar_proyecto(quien, proyecto):
    """Quita el audio de una copia recién borrada.

    «Borrar copia» debe borrar la copia COMPLETA: si el audio se queda, ocupa
    disco en el servidor sin que nadie pueda volver a borrarlo, porque LIST y
    DELETE de audio exigen que el proyecto siga existiendo.
    Devuelve cuántos audios se quitaron.
    """
    d = _audio_nube_leer()
    audios = d["usuarios"].get(quien, {}).get("audios", {})
    n = 0
    for fid in list(audios):
        if audios[fid].get("proyecto") != proyecto:
            continue
        try:
            os.remove(_audio_nube_ruta(fid))
        except OSError:
            pass
        del audios[fid]
        n += 1
    if n:
        _audio_nube_guardar(d)
    return n


def _audio_nube_tipo_ok(tipo):
    tipo = (tipo or "").strip().lower()
    return (
        tipo.startswith("audio/")
        or tipo.startswith("video/")
        or tipo in ("application/octet-stream", "")
    )


def computo_analizar(wav, tope=MAX_AUDIO, cabeceras=None):
    """Analiza un WAV con el motor de la app, EJECUTADO EN EL SERVIDOR (J16).

    Por qué existe: hasta ahora el análisis solo podía correr en el navegador
    (Web Audio) y la Pi no servía para nada de esto — no había ninguna ruta
    para pedirle que analice. Aquí la hay, y corre el MISMO código que el
    navegador: `herramientas/computo_analisis.js` carga
    `js/motores/analisis.js::analizarPCM` y `js/motores/tempo.js`. No hay un
    segundo algoritmo reescrito en Python que un día pueda discrepar sin que
    nadie se entere.

    El audio NO se guarda: se analiza y se descarta. Devuelve
    (código HTTP, cuerpo) para que el manejador solo tenga que responder.

    Errores, todos explícitos: 400 (WAV vacío o inválido — culpa del
    cliente), 413 (más grande que `tope`), 503 `sin_motor` (el servidor no
    tiene `node`; la Pi de hoy es este caso), 504 (se pasó de
    COMPUTO_TIMEOUT_S), 500 (el arnés falló por algo que no es el audio).
    """
    if not wav:
        return 400, {"ok": False, "error": _msg("computo_sin_cuerpo", cabeceras)}
    if len(wav) > tope:
        return 413, {
            "ok": False,
            "error": _msg("computo_grande", cabeceras, tope // (1024 * 1024)),
        }
    if not os.path.isfile(RUTA_COMPUTO):
        return 500, {"ok": False, "error": _msg("computo_sin_arnes", cabeceras)}
    if not shutil.which("node"):
        return 503, {
            "ok": False,
            "error": _msg("computo_sin_motor", cabeceras),
            "detalle": _msg("computo_sin_node", cabeceras),
        }
    try:
        r = subprocess.run(
            ["node", RUTA_COMPUTO],
            input=wav,
            stdout=subprocess.PIPE,
            stderr=subprocess.PIPE,
            timeout=COMPUTO_TIMEOUT_S,
        )
    except subprocess.TimeoutExpired:
        return 504, {
            "ok": False,
            "error": _msg("computo_tarda", cabeceras) % COMPUTO_TIMEOUT_S,
        }
    except OSError as e:
        return 503, {
            "ok": False,
            "error": _msg("computo_sin_motor", cabeceras),
            "detalle": str(e)[:200],
        }

    try:
        res = json.loads((r.stdout or b"").decode("utf-8", "replace").strip() or "{}")
    except ValueError:
        res = {}
    if r.returncode != 0 or not res.get("ok"):
        detalle = str(res.get("error") or "").strip()
        if not detalle:
            detalle = (r.stderr or b"").decode("utf-8", "replace").strip()[
                :300
            ] or "fallo desconocido al analizar"
        # ¿Es el AUDIO el que está mal? Entonces es 400 (cliente), no 500:
        # el mismo criterio que el resto de la API.
        codigo = 400 if "wav inválido" in detalle else 500
        return codigo, {"ok": False, "error": detalle}
    analisis = res.get("analisis")
    if not isinstance(analisis, dict) or not analisis:
        return 500, {"ok": False, "error": _msg("computo_vacio", cabeceras)}
    return 200, {
        "ok": True,
        "analisis": analisis,
        "procedencia": {
            "motor": str(analisis.get("motor") or "web"),
            "ejecutado_en": "servidor",
            "runner": "node",
        },
    }


def smtp_leer():
    try:
        with open(ARCHIVO_SMTP, "r", encoding="utf-8") as f:
            d = json.load(f)
        if d.get("host") and d.get("user"):
            return d
    except Exception:
        pass
    return None


# ---------------- usuarios (admin / pro / free) ----------------


def usuarios_leer():
    """Carga usuarios.json. Migra el admin antiguo (acceso.json) si hace falta."""
    try:
        with open(ARCHIVO_USUARIOS, "r", encoding="utf-8") as f:
            d = json.load(f)
        if isinstance(d, dict) and isinstance(d.get("usuarios"), list):
            return d["usuarios"]
    except Exception:
        pass
    lista = []
    viejo = leer_acceso()
    if viejo:  # migración: el dueño pasa a ser el primer admin
        lista.append(
            {
                "id": "u_" + secrets.token_hex(4),
                "usuario": viejo["usuario"],
                "email": "",
                "sal": viejo["sal"],
                "hash": viejo["hash"],
                "rol": "admin",
                "estado": "activo",
                "creado": viejo.get("creado", ""),
                "creado_ts": time.time(),
                "pro_hasta": None,
                "nota": "migrado del acceso original",
            }
        )
        usuarios_guardar(lista)
    return lista


def usuarios_guardar(lista):
    tmp = ARCHIVO_USUARIOS + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump({"usuarios": lista}, f, ensure_ascii=False, indent=1)
    try:
        os.chmod(tmp, 0o600)
    except OSError:
        pass
    os.replace(tmp, ARCHIVO_USUARIOS)


def usuario_por_nombre(nombre):
    nombre = (nombre or "").strip()
    for u in usuarios_leer():
        if u.get("usuario", "").lower() == nombre.lower():
            return u
    return None


def email_libre(email):
    email = (email or "").strip().lower()
    return not any(u.get("email", "").lower() == email for u in usuarios_leer())


def admins_activos(excluir=None):
    """Administradores activos en los DOS registros.

    El «último administrador» se contaba solo en `usuarios.json`, así que
    una cuenta creada por correo con rol de administrador no se podía
    borrar ni bloquear aunque quedaran otros: el servidor decía «no puedes
    borrar el último administrador» siendo falso. Ahora se cuentan todos.
    `excluir` es el id de la cuenta que se está borrando o cambiando, que
    ya no puede contar como salvaguarda de sí misma.
    """
    n = 0
    for x in usuarios_leer():
        if (
            x.get("rol") == "admin"
            and x.get("estado") != "bloqueado"
            and x.get("id") != excluir
        ):
            n += 1
    for x in (_free_leer().get("usuarios") or {}).values():
        if (
            x.get("rol") == "admin"
            and x.get("estado") != "bloqueado"
            and x.get("id") != excluir
        ):
            n += 1
    return n


def pro_vencido(u):
    hasta = u.get("pro_hasta")
    if not hasta:
        return True
    try:
        return time.time() > float(hasta)
    except (TypeError, ValueError):
        return True


def trial_restante(u, dias):
    """Segundos de prueba que le quedan a un usuario free."""
    creado = u.get("creado_ts")
    if not creado:
        return max(0.0, dias * 86400)
    restante = dias * 86400 - (time.time() - float(creado))
    return max(0.0, restante)


# =====================================================================
# Prueba gratuita de 7 días identificada por correo (registro central)
# =====================================================================
#
# El registro de disco es la fuente de verdad. No guarda contraseñas, claves
# ni secretos: sólo operativa (correo, fechas, estado, dispositivos y señales
# mínimas de IP). La IP se guarda RESUMIDA (hash con sal por instalación),
# nunca como dirección en claro.


def _free_leer():
    """Lee el registro Free. Si está corrupto, se reorganiza vacío."""
    try:
        with open(ARCHIVO_FREE, "r", encoding="utf-8") as f:
            d = json.load(f)
    except Exception:
        d = {}
    if not isinstance(d, dict):
        d = {}
    if not isinstance(d.get("usuarios"), dict):
        d["usuarios"] = {}
    if not isinstance(d.get("verificaciones"), dict):
        d["verificaciones"] = {}
    if not isinstance(d.get("accesos"), dict):
        d["accesos"] = {}
    if not isinstance(d.get("ip_sal"), str) or not d.get("ip_sal"):
        d["ip_sal"] = secrets.token_hex(16)
    # Saneo mínimo: cada usuario debe ser dict con id.
    limpios = {}
    for k, u in list(d["usuarios"].items()):
        if isinstance(u, dict) and u.get("id"):
            limpios[u["id"]] = u
    d["usuarios"] = limpios
    return d


def _free_guardar(d):
    # Los códigos caducados se limpian aquí, aprovechando la escritura que ya
    # se hace (nada de ciclo extra de leer-y-escribir, que es donde se pierden
    # cosas). La escritura sigue siendo atómica: temporal + os.replace.
    d["codigos"], _ = _purgar_caducados(d.get("codigos") or {})
    tmp = ARCHIVO_FREE + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(d, f, ensure_ascii=False, indent=1)
    try:
        os.chmod(tmp, 0o600)
    except OSError:
        pass
    os.replace(tmp, ARCHIVO_FREE)


def _free_email_normal(email):
    return (email or "").strip().lower()


def _free_ip_resumida(d, ip):
    """Hash de la IP con sal de la instalación: señal de abuso, no identidad."""
    if not ip:
        return ""
    return hashlib.sha256(
        (d.get("ip_sal", "") + "|" + str(ip)).encode("utf-8")
    ).hexdigest()[:32]


def _free_evento(u, tipo, detalle=""):
    u.setdefault("eventos", [])
    u["eventos"].append(
        {
            "t": round(time.time(), 3),
            "tipo": str(tipo)[:40],
            "detalle": str(detalle)[:160],
        }
    )
    if len(u["eventos"]) > 80:
        del u["eventos"][:-80]


def _free_dispositivo_id(dispositivo):
    dip = (dispositivo or "").strip()
    if not dip or len(dip) > 120 or not all(c.isalnum() or c in "-_:" for c in dip):
        return ""
    return dip


def _free_asociar(u, ip_h, dispositivo, ip_real):
    """Asocia un identificador aleatorio y una señal de IP mínima."""
    if dispositivo:
        disp = u.setdefault("dispositivos", {})
        d0 = disp.setdefault(
            dispositivo,
            {
                "primera": round(time.time(), 3),
                "ultima": round(time.time(), 3),
                "veces": 0,
            },
        )
        d0["ultima"] = round(time.time(), 3)
        d0["veces"] = int(d0.get("veces", 0)) + 1
    if ip_h:
        ips = u.setdefault("ips", {})
        i0 = ips.setdefault(
            ip_h,
            {
                "primera": round(time.time(), 3),
                "ultima": round(time.time(), 3),
                "veces": 0,
            },
        )
        i0["ultima"] = round(time.time(), 3)
        i0["veces"] = int(i0.get("veces", 0)) + 1


def _free_emitir_acceso(d, u, ttl=3600):
    """Token de acceso de un solo uso para crear sesión Free.

    No se devuelve el `usuario_id` como credencial: quien entra presenta el
    token que acaba de obtener tras verificar el correo o recuperar la cuenta
    desde un dispositivo ya asociado.
    """
    token = secrets.token_urlsafe(24)
    d.setdefault("accesos", {})[token] = {
        "usuario_id": u.get("id", ""),
        "expira": time.time() + max(60, int(ttl)),
    }
    return token


def _free_consumir_acceso(d, token):
    """Valida un token de acceso y lo consume. Devuelve el usuario o None."""
    token = (token or "").strip()
    reg = (d.get("accesos") or {}).get(token)
    if not reg:
        return None
    if float(reg.get("expira") or 0) < time.time():
        d["accesos"].pop(token, None)
        return None
    u = d["usuarios"].get(reg.get("usuario_id"))
    d["accesos"].pop(token, None)
    return u


def free_estado_publico(u, dias, incluir_id=False):
    """Estado que necesita la app, sin exponer correos de otras cuentas.

    El `usuario_id` NO se devuelve por defecto: no es una credencial y la
    app no lo necesita para crear sesión cuando existe token de acceso.

    INC Free→Pro: la fecha que se enseña es la de la suscripción VIGENTE.
    Una cuenta creada por correo que el administrador pasa a Pro tiene dos
    fichas: la de la prueba gratuita (`caduca_ts`) y la de Pro
    (`pro_hasta_ts`). Antes solo se miraba la primera, así que la interfaz
    seguía mostrando la caducidad de la prueba ya sustituida. Ahora, si la
    cuenta es Pro y su suscripción está vigente, `caduca` y `restante` salen
    de `pro_hasta_ts`; la fecha de la prueba se mantiene aparte como dato
    informativo, no como lo que caduca.
    """
    inicio = float(u.get("inicio_ts") or 0)
    caduca = float(u.get("caduca_ts") or 0)
    pro_hasta = float(u.get("pro_hasta_ts") or 0)
    verificada = bool(u.get("email_verificado"))
    es_pro = (u.get("rol") == "pro") and pro_hasta > time.time()
    if es_pro:
        # La suscripción que manda es la de Pro.
        caduca_efectiva = pro_hasta
        restante = max(0.0, pro_hasta - time.time())
        estado = "activa" if verificada else "pendiente"
    else:
        caduca_efectiva = caduca
        restante = max(0.0, caduca - time.time()) if inicio and caduca else 0.0
        if not verificada:
            estado = "pendiente"
        else:
            estado = "expirada" if (inicio and restante <= 0) else "activa"
    salida = {
        "estado": estado,
        "verificada": verificada,
        "activo": estado == "activa",
        "dias": dias,
        "inicio": inicio or None,
        "caduca": caduca_efectiva or None,
        "restante_s": restante,
        "pro": es_pro,
        "pro_hasta": pro_hasta or None,
        "prueba_caduca": caduca or None,
    }
    if incluir_id:
        salida["usuario_id"] = u.get("id", "")
    return salida


def _free_usuario_por_email(d, email):
    email = _free_email_normal(email)
    for u in d["usuarios"].values():
        if _free_email_normal(u.get("email")) == email:
            return u
    return None


def _free_por_email(email):
    """Cuenta creada por correo con ese correo (o None).

    Abre el registro ella sola, para que la recuperación de contraseña y la
    entrada con correo y contraseña no tengan que hacerlo por su cuenta.
    """
    email = _free_email_normal(email)
    if not email:
        return None
    for u in (_free_leer().get("usuarios") or {}).values():
        if _free_email_normal(u.get("email")) == email:
            return u
    return None


def _free_por_email_con_clave(email):
    """Cuenta creada por correo con ese correo Y con contraseña (o None).

    Es la que puede entrar con «correo y contraseña» en la pantalla de
    acceso. Las demás sólo entran con el código de un solo uso.
    """
    u = _free_por_email(email)
    return u if (u and u.get("hash")) else None


def _free_usuarios_por_dispositivo(d, dispositivo):
    sal = []
    for u in d["usuarios"].values():
        if dispositivo and dispositivo in (u.get("dispositivos") or {}):
            sal.append(u)
    return sal


def _free_ips_usadas(d, ip_h):
    if not ip_h:
        return 0
    return sum(1 for u in d["usuarios"].values() if ip_h in (u.get("ips") or {}))


# ---------------- Código de acceso Free (sin enlace mágico) ----------------
#
# La prueba Free se demuestra con un CÓDIGO que llega por correo y se teclea
# a mano en la pantalla. Antes se enviaba un ENLACE con un token dentro
# (`/?free_token=…`) y la pantalla, además de ofrecer pegarlo, lo detectaba en
# la URL y entraba sola: el correo prometía una cosa y la app aceptaba otra.
# Ese camino queda cerrado: sólo hay código.
#
# El código se guarda HASHEADO (PBKDF2), nunca en claro. La sal es el id de la
# cuenta, que ya vive en el registro, así que no hay un secreto más que
# custodiar. La tabla se indexa POR CUENTA y no por código: si dos cuentas
# recibieran el mismo código, con índice por código una podría verificar la
# otra.


def _free_cfg_codigo():
    """Ajustes del código, acotados para que un valor absurdo no rompa nada."""
    cfg = config_leer()

    def _i(clave, por_defecto, minimo, maximo):
        try:
            v = int(cfg.get(clave, por_defecto))
        except (TypeError, ValueError):
            v = por_defecto
        return max(minimo, min(maximo, v))

    return {
        "largo": _i("free_codigo_largo", 6, 4, 10),
        "minutos": _i("free_codigo_minutos", 15, 1, 1440),
        "intentos": _i("free_codigo_intentos", 5, 3, 20),
        "reenvio_seg": _i("free_reenvio_seg", 60, 0, 3600),
        "envios_hora": _i("free_envios_hora", 5, 1, 50),
    }


def _free_codigo_hash(usuario_id, codigo):
    """Hash del código. PBKDF2 con 120k vueltas porque un código de 6 dígitos
    es corto: adivinarlo desde el fichero de registro tiene que salir caro."""
    sal = ("mds-free-codigo:" + str(usuario_id or "")).encode("utf-8")
    return hashlib.pbkdf2_hmac(
        "sha256", str(codigo or "").encode("utf-8"), sal, 120000
    ).hex()


def _free_codigo_nuevo(largo):
    """Código nuevo. Separado en su propia función para que las pruebas puedan
    sustituirlo y comprobar TODO el flujo (caducidad, intentos, reutilización)
    sin depender del azar ni de un correo real. En producción siempre es
    `secrets` y no hay forma de fijarlo desde fuera."""
    return "".join(secrets.choice("0123456789") for _ in range(largo))


def _free_codigo_emitir(d, u, cfg=None):
    """Genera o renueva el código de una cuenta. Lo devuelve EN CLARO (para
    el correo) y guarda sólo el hash. Renovar invalida el anterior: nunca hay
    dos códigos vigentes para la misma cuenta."""
    cfg = cfg or _free_cfg_codigo()
    codigo = _free_codigo_nuevo(cfg["largo"])
    ahora = time.time()
    reg = d.setdefault("codigos", {}).get(u["id"]) or {}
    envios = [t for t in (reg.get("envios") or []) if ahora - t < 3600]
    envios.append(ahora)
    d.setdefault("codigos", {})[u["id"]] = {
        "hash": _free_codigo_hash(u.get("id"), codigo),
        "expira": ahora + cfg["minutos"] * 60,
        "intentos": 0,
        "emitido": ahora,
        "envios": envios,
    }
    return codigo


def _free_codigo_consultar(d, usuario_id):
    """Devuelve (registro, error) sin descubrir más de lo necesario."""
    reg = (d.get("codigos") or {}).get(usuario_id)
    if not reg:
        return None, "código no válido o caducado"
    if float(reg.get("expira") or 0) < time.time():
        d["codigos"].pop(usuario_id, None)
        return None, "el código ha caducado"
    if int(reg.get("intentos") or 0) >= 5:
        return None, "demasiados intentos con este código"
    return reg, ""


def _free_usuario_por_id(d, usuario_id):
    return (d.get("usuarios") or {}).get(usuario_id)


def _free_metodos(u):
    """Métodos de acceso de una cuenta. «correo» es el de la prueba
    gratuita; los demás se rellenan al vincular un proveedor externo."""
    metodos = ["correo"]
    for prov in ("google", "apple", "microsoft"):
        if u.get(prov + "_sub") or u.get(prov + "_id"):
            metodos.append(prov)
    # Contraseña local: la pone la propia cuenta desde la pantalla de
    # recuperación. Se ve en el panel para que el administrador sepa que esa
    # cuenta entra además con su correo y su contraseña.
    if u.get("hash"):
        metodos.append("clave")
    return metodos


def _free_ultimo_acceso(u):
    """Marca de tiempo del último movimiento de la cuenta, si hay eventos."""
    return max([e.get("t") or 0 for e in (u.get("eventos") or [])] or [0]) or None


def free_solicitar(email, ip, dispositivo, cabeceras=None):
    """Crea o recupera una prueba identificada. Devuelve estado y éxito email."""
    d = _free_leer()
    email = _free_email_normal(email)
    if not email or "@" not in email or "." not in email.split("@")[-1]:
        return {"ok": False, "error": _msg("free_correo_mal", cabeceras)}
    if len(email) > 200:
        return {"ok": False, "error": _msg("free_correo_largo", cabeceras)}
    dispositivo = _free_dispositivo_id(dispositivo)
    ip_h = _free_ip_resumida(d, ip)
    cfg = _free_cfg_codigo()

    # Límite de envíos: sin esto, un correo ajeno (o uno cualquiera) se puede
    # usar para fabricar correos infinitos. Se mide por cuenta y se mira
    # antes de crear nada.
    u_previa = _free_usuario_por_email(d, email)
    if u_previa:
        reg = (d.get("codigos") or {}).get(u_previa["id"]) or {}
        envios = [t for t in (reg.get("envios") or []) if time.time() - t < 3600]
        if (
            envios
            and cfg["reenvio_seg"]
            and time.time() - max(envios) < cfg["reenvio_seg"]
        ):
            _free_guardar(d)
            return {
                "ok": False,
                "error": _msg("free_codigo_pronto", cabeceras),
                "estado": "espera",
            }
        if len(envios) >= cfg["envios_hora"]:
            _free_guardar(d)
            return {
                "ok": False,
                "error": _msg("free_demasiados", cabeceras),
                "estado": "limite",
            }

    u = u_previa
    if u:
        if not u.get("email_verificado"):
            estado = "pendiente"
        else:
            inicio = float(u.get("inicio_ts") or 0)
            caduca = float(u.get("caduca_ts") or 0)
            estado = "expirada" if (inicio and time.time() >= caduca) else "activa"
        if estado in ("activa", "expirada"):
            # Primero se mira si el dispositivo ya estaba asociado. Si se
            # asociase antes de comprobarlo, cualquier navegador nuevo pasaría
            # por conocido y la recuperación sin correo sería universal.
            dispositivo_conocido = bool(
                dispositivo and dispositivo in (u.get("dispositivos") or {})
            )
            _free_asociar(u, ip_h, dispositivo, ip)
            _free_evento(u, "recuperada", estado)
            if dispositivo_conocido:
                token_acceso = _free_emitir_acceso(d, u)
                _free_guardar(d)
                return {
                    "ok": True,
                    "enviado": False,
                    "estado": "recuperada",
                    "access_token": token_acceso,
                    "free": free_estado_publico(
                        u, int(config_leer().get("dias_prueba", 7) or 7)
                    ),
                }
            # Dispositivo nuevo: hay que volver a demostrar que se posee el
            # correo. Sin SMTP ello no es posible, y se dice con honestidad.
            cfg = _free_cfg_codigo()
            codigo = _free_codigo_emitir(d, u, cfg)
            _free_guardar(d)
            ok_mail, detalle = correo_enviar(
                email,
                "Código para recuperar tu prueba gratuita de SkateDS",
                "Has pedido recuperar tu prueba gratuita de SkateDS.\n\n"
                "Tu código de verificación es:\n\n    " + codigo + "\n\n"
                "Escríbelo en la pantalla de SkateDS que lo está pidiendo.\n"
                "Caduca en %d minutos y sólo se puede usar una vez.\n" % cfg["minutos"],
            )
            return {
                "ok": True,
                "enviado": ok_mail,
                "estado": "recuperacion",
                "detalle": detalle if not ok_mail else "",
                "free": free_estado_publico(
                    u, int(config_leer().get("dias_prueba", 7) or 7)
                ),
            }

    # Cuenta nueva con un correo que no tiene prueba previa.
    if dispositivo:
        usados = _free_usuarios_por_dispositivo(d, dispositivo)
        if any(x.get("email_verificado") for x in usados):
            _free_guardar(d)
            return {"ok": False, "error": _msg("free_ya_usado", cabeceras)}
    if _free_ips_usadas(d, ip_h) >= 5:
        _free_guardar(d)
        return {"ok": False, "error": _msg("free_red", cabeceras)}

    ahora = time.time()
    if not u:
        uid = "free_" + secrets.token_hex(8)
        u = {
            "id": uid,
            "email": email,
            "email_verificado": False,
            "creado_ts": ahora,
            "inicio_ts": None,
            "caduca_ts": None,
            "dispositivos": {},
            "ips": {},
            "eventos": [],
        }
        d["usuarios"][uid] = u
    _free_evento(u, "solicitud", "correo pendiente de verificación")
    if ip_h:
        _free_asociar(u, ip_h, "", ip)
    cfg = _free_cfg_codigo()
    codigo = _free_codigo_emitir(d, u, cfg)
    _free_guardar(d)

    ok_mail, detalle = correo_enviar(
        email,
        "Código para tu prueba gratuita de SkateDS",
        "Has solicitado la prueba gratuita de SkateDS.\n\n"
        "Tu código de verificación es:\n\n    " + codigo + "\n\n"
        "Escríbelo en la pantalla de SkateDS que lo está pidiendo.\n"
        "Caduca en %d minutos y sólo se puede usar una vez.\n" % cfg["minutos"],
    )
    return {
        "ok": True,
        "enviado": ok_mail,
        "estado": "pendiente",
        "detalle": detalle if not ok_mail else "",
        "free": free_estado_publico(u, int(config_leer().get("dias_prueba", 7) or 7)),
    }


def free_verificar_codigo(email, codigo, ip, dispositivo, cabeceras=None):
    """Verifica el CÓDIGO que llega por correo. El servidor manda.

    Sin enlace mágico: esto se llama con el código que la persona tecleó en
    la pantalla. Un solo uso, caduca, y cuenta los intentos.

    El mensaje de error es el mismo falte el correo, falte el código o esté
    mal: así nadie puede usar esta pantalla para saber qué direcciones están
    registradas.
    """
    d = _free_leer()
    email = _free_email_normal(email)
    codigo = re.sub(r"\D", "", str(codigo or ""))
    u = _free_usuario_por_email(d, email)
    if not u or not codigo:
        return {"ok": False, "error": _msg("free_codigo_mal", cabeceras)}
    reg, error = _free_codigo_consultar(d, u["id"])
    if error:
        _free_guardar(d)
        return {"ok": False, "error": error}
    if not hmac.compare_digest(reg.get("hash", ""), _free_codigo_hash(u["id"], codigo)):
        reg["intentos"] = int(reg.get("intentos") or 0) + 1
        _free_guardar(d)
        return {"ok": False, "error": _msg("free_codigo_mal", cabeceras)}
    # Correcto: el código se consume aquí, no puede volver a usarse.
    d["codigos"].pop(u["id"], None)
    dias = int(config_leer().get("dias_prueba", 7) or 7)
    ahora = time.time()
    u["email_verificado"] = True
    if not u.get("inicio_ts") or not u.get("caduca_ts"):
        u["inicio_ts"] = ahora
        u["caduca_ts"] = ahora + dias * 86400
    _free_asociar(u, _free_ip_resumida(d, ip), _free_dispositivo_id(dispositivo), ip)
    _free_evento(u, "verificada", "correo verificado con código")
    token_acceso = _free_emitir_acceso(d, u)
    _free_guardar(d)
    return {
        "ok": True,
        "estado": "activa",
        "access_token": token_acceso,
        "free": free_estado_publico(u, dias),
    }


def free_estado_para_sesion(usuario_id, ip, dispositivo, cabeceras=None):
    """Estado operativo de una cuenta Free ya verificada."""
    d = _free_leer()
    u = d["usuarios"].get(usuario_id)
    if not u:
        return {"ok": False, "error": _msg("free_sin_cuenta", cabeceras)}
    dias = int(config_leer().get("dias_prueba", 7) or 7)
    if not u.get("email_verificado"):
        return {
            "ok": False,
            "error": _msg("free_sin_verificar", cabeceras),
            "free": free_estado_publico(u, dias),
        }
    _free_asociar(u, _free_ip_resumida(d, ip), _free_dispositivo_id(dispositivo), ip)
    _free_evento(u, "entrada", "sesión Free verificada")
    _free_guardar(d)
    estado = free_estado_publico(u, dias)
    if estado["estado"] == "expirada":
        return {
            "ok": False,
            "error": _msg("free_caducada", cabeceras),
            "free": estado,
        }
    return {"ok": True, "free": estado}


def smtp_modo(cfg):
    """Qué variante de SMTP hay que usar: `ssl`, `starttls` o `auto`.

    Auditado (D2): antes se usaba SIEMPRE `SMTP_SSL` con el puerto 465. Con un
    servidor de 587 —que es el de Gmail, y el que tiene esta instalación— eso
    falla con `SSL: WRONG_VERSION_NUMBER`, porque en 587 el cifrado se negocia
    con STARTTLS sobre un puerto en claro. No es un fallo de credenciales: es
    habla el protocolo equivocado.

    Tres reglas, y en este orden:
      1. Si la configuración dice el modo, ese es (lo que haya puesto quien
         configuró el servidor manda).
      2. Si no lo dice, el puerto lo decide: 465 es SSL implícito, 587 y 25 son
         STARTTLS. Es el criterio que usan todos los proveedores.
      3. Si el puerto tampoco sirve, se deduce del host (`gmail`/`outlook`/
         `office365`/`yahoo` son STARTTLS casi siempre).
    """
    m = (
        str((cfg or {}).get("modo") or (cfg or {}).get("security") or "")
        .strip()
        .lower()
    )
    if m in ("ssl", "smtps", "tls_directo", "465"):
        return "ssl"
    if m in ("starttls", "tls", "587", "submission"):
        return "starttls"
    try:
        puerto = int((cfg or {}).get("port") or 0)
    except (TypeError, ValueError):
        puerto = 0
    if puerto == 465:
        return "ssl"
    if puerto in (587, 25, 2525):
        return "starttls"
    host = str((cfg or {}).get("host") or "").lower()
    if any(
        x in host
        for x in (
            "gmail",
            "google",
            "outlook",
            "office365",
            "hotmail",
            "yahoo",
            "icloud",
        )
    ):
        return "starttls"
    return "ssl"


def smtp_estado_guardar(estado, detalle=""):
    """Deja constancia de si el envío funciona de verdad (D4).

    Antes el panel decía «SMTP configurado», que solo significa que hay un
    fichero con un host dentro: no dice si el envío sale. Se guardaba el
    resultado de la última prueba con su fecha para poder distinguir
    «configurado» de «verificado» y de «falló, y por qué».
    """
    try:
        cfg = smtp_leer() or {}
        cfg["verificado"] = bool(estado)
        cfg["verificado_en"] = datetime.datetime.now().isoformat(timespec="seconds")
        cfg["verificado_error"] = _smtp_error_seguro(detalle, cfg)
        tmp = ARCHIVO_SMTP + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(cfg, f, ensure_ascii=False, indent=1)
        try:
            os.chmod(tmp, 0o600)
        except OSError:
            pass
        os.replace(tmp, ARCHIVO_SMTP)
        return True
    except Exception:
        return False


def _smtp_error_seguro(detalle, cfg):
    """Nunca devuelve la contraseña, ni si el servidor la ecoa en el error."""
    texto = str(detalle or "")[:200]
    clave = (cfg or {}).get("password") or ""
    if clave:
        texto = texto.replace(clave, "***")
    return texto


# Nombre del producto. Antes las notificaciones salían con «MusicDetectStudio»
# repartido por plantillas y asuntos: de ahí venía el asunto
# «MusicDetectStudio: copia de seguridad correcta». Ahora hay UN sitio.
MARCA = "SkateDS"

# Dominios que nunca son una dirección real: son los reservados para pruebas
# y documentación (RFC 2606) más los que usa la instalación local de mentora.
# `admin@local.test` —que Gmail rechazaba con «no se ha encontrado el dominio
# local.test»— sale de aquí, no de un destino configurado a propósito.
_DOMINIOS_NO_REALES = (
    "test",
    "invalid",
    "localhost",
    "example",
    "local",
    "internal",
    "lan",
    "home",
    "arpa",
)


def correo_destino_valido(direccion):
    """¿Se puede usar esta dirección como destinatario real?

    Devuelve (vale, motivo). No se sustituye ni se inventa ninguna: si no vale,
    no se envía y se dice por qué. Comprueba la forma y rechaza los dominios
    reservados para pruebas, que es de donde salían los envíos fantasma."""
    d = str(direccion or "").strip()
    if not d:
        return False, "no hay dirección"
    if d.count("@") != 1:
        return False, "la dirección no tiene una sola @"
    usuario, dominio = d.split("@", 1)
    if not usuario or not dominio:
        return False, "falta el usuario o el dominio"
    if any(c in d for c in ' \t<>(),:;"[]\\'):
        return False, "la dirección tiene caracteres no válidos"
    partes = dominio.lower().split(".")
    if len(partes) < 2 or not all(partes):
        return False, "al dominio le falta un punto (p. ej. .com)"
    if len(partes[-1]) < 2:
        return False, "la extensión del dominio es demasiado corta para ser real"
    if partes[-1] in _DOMINIOS_NO_REALES:
        return (
            False,
            "el dominio «%s» es de pruebas, no existe en Internet" % dominio.lower(),
        )
    return True, ""


def correo_remitente_visible(cfg):
    """Nombre visible del remitente: SkateDS con la dirección configurada.

    No confunde dirección con nombre: la cuenta que envía es la de siempre, lo
    que se añade es el nombre que ve el lector. Si en Admin → Correo se puso un
    «De» con nombre escrito, ese manda."""
    direccion = str(cfg.get("from") or cfg.get("user") or "").strip()
    if not direccion:
        return ""
    if "<" in direccion:  # ya trae nombre: se respeta
        return direccion
    try:
        from email.utils import formataddr

        return formataddr((MARCA, direccion))
    except Exception:
        return direccion


# ---------------- correo masivo (Administración → Enviar correo) ----------
# Las plantillas salen de lo que pidió el administrador, TAL CUAL, con los
# huecos entre corchetes para que él los rellene en el cuadro antes de enviar.
# Se guardan aquí (y no en el JS) para que el servidor pueda resolver los
# huecos que dependen de los datos (el nombre de cada usuario) y para que un
# cambio de plantilla no dependa de recargar la página de nadie.
# ---------------- correo masivo (Administración → Enviar correo) ----------
# Las plantillas salen de lo que pidió el administrador, TAL CUAL, con los
# huecos entre corchetes para que él los rellene en el cuadro antes de enviar.
# Cada texto está en los CUATRO idiomas de la aplicación: el administrador
# elige en qué idioma sale el envío y TODO el mensaje (asunto, plantilla y
# despedida) va en ese idioma.
PLANTILLAS_CORREO = {
    "novedades": {
        "titular": {
            "es": "Novedades de la versión",
            "ca": "Novetats de la versió",
            "eu": "Bertsioaren berritasunak",
            "gl": "Novidades da versión",
        },
        "asunto": {
            "es": "[PATIN] SkateDS se actualiza: novedades para tu gestión diaria",
            "ca": "[PATIN] SkateDS s'actualitza: novetats per a la teva gestió diària",
            "eu": "[PATIN] SkateDS eguneratzen da: eguneroko kudeaketarako berritasunak",
            "gl": "[PATIN] SkateDS actualízase: novidades para a túa xestión diaria",
        },
        "cuerpo": {
            "es": (
                "Hola, [Nombre del usuario]:\n\n"
                "Tenemos buenas noticias. Acabamos de lanzar una nueva "
                "actualización de SkateDS, diseñada para que la gestión de "
                "tus programas de patinaje artístico sea aún más ágil y "
                "completa. [PATIN]\n\n"
                "🆕 ¿Qué hay de nuevo?\n"
                "Hemos trabajado en mejoras pensadas para tu día a día:\n\n"
                "[Novedades de la versión] ✨\n\n"
                "🕹️ ¿Cómo probarlo?\n"
                "Solo tienes que abrir este enlace en tu dispositivo:\n\n"
                "👉 https://skateds.duckdns.org\n\n"
                "Si aún no ves la actualización, espera unos minutos y "
                "vuelve a probarlo. La actualización se aplicará "
                "automáticamente.\n\n"
                "💬 Queremos saber tu opinión\n"
                "Pruébalo y cuéntanos qué te parece. ¿Te resulta útil? "
                "¿Echas algo en falta? ¿Tienes alguna idea para mejorar la "
                "gestión de tus programas? Responde a este correo y nos lo "
                "cuentas. Leemos todos los comentarios.\n\n"
                "¡Dale caña y disfruta de la nueva versión!\n\n"
                "Un saludo,\nEl equipo de SkateDS\n"
                "Tu patinaje, bajo control. 🏆\n"
            ),
            "ca": (
                "Hola, [Nombre del usuario]:\n\n"
                "Tenim molt bones notícies. Acabem de llançar una nova "
                "actualització de SkateDS, pensada perquè la gestió dels "
                "teus programes de patinatge artístic sigui encara més "
                "àgil i completa. [PATIN]\n\n"
                "🆕 Què hi ha de nou?\n"
                "Hem treballat en millores pensades per al teu dia a dia:\n\n"
                "[Novedades de la versión] ✨\n\n"
                "🕹️ Com provar-ho?\n"
                "Només has d'obrir aquest enllaç al teu dispositiu:\n\n"
                "👉 https://skateds.duckdns.org\n\n"
                "Si encara no veus l'actualització, espera uns minuts i "
                "torna-ho a provar. L'actualització s'aplicarà "
                "automàticament.\n\n"
                "💬 Volem saber la teva opinió\n"
                "Prova-la i explica'ns què et sembla. T'és útil? Trobes que "
                "manca res? Tens alguna idea per millorar la gestió dels "
                "teus programes? Respon a aquest correu i explica'ns-ho. "
                "Llegim tots els comentaris.\n\n"
                "Som-hi [PATIN]\n\n"
                "Una salutació,\nL'equip de SkateDS\n"
                "El teu patinatge, sota control. 🏆\n"
            ),
            "eu": (
                "Kaixo, [Nombre del usuario]:\n\n"
                "Berri oso onak ditugu. SkateDS-en eguneraketa berri bat "
                "atera dugu, arte-patinatze zure programen kudeaketa "
                "arinagoa eta osoagoa izan dadin diseinatua. [PATIN]\n\n"
                "🆕 Zer berri?\n"
                "Zure egunerokorako pentsatutako hobekuntzetan lan egin "
                "dugu:\n\n"
                "[Novedades de la versión] ✨\n\n"
                "🕹️ Nola probatu?\n"
                "Zure gailuan esteka hau irekitzea besterik ez duzu:\n\n"
                "👉 https://skateds.duckdns.org\n\n"
                "Oraindik eguneraketa ikusten ez baduzu, itxaron minutu "
                "batzuk eta saiatu berriro. Eguneraketa automatikoki "
                "aplikatuko da.\n\n"
                "💬 Zure iritzia jakin nahi dugu\n"
                "Probatu eta konta iezaguzu zer iruditzen zaizun. "
                "Erabilgarria iruditzen zaizu? Zerbait falta zaizu? Zure "
                "programen kudeaketa hobetzeko ideiarik? Erantzun mezu honi "
                "eta konta iezaguzu. Iruzkin guztiak irakurtzen ditugu.\n\n"
                "Eman gogor!\n\n"
                "Agur bat,\nSkateDS taldea\n"
                "Zure patinatzea, kontrolpean. 🏆\n"
            ),
            "gl": (
                "Ola, [Nombre del usuario]:\n\n"
                "Temos moi boas novas. Acabamos de lanzar unha nova "
                "actualización de SkateDS, deseñada para que a xestión dos "
                "teus programas de patinaxe artística sexa aínda máis áxil "
                "e completa. [PATIN]\n\n"
                "🆕 Que hai de novo?\n"
                "Traballamos en melloras pensadas para o teu día a día:\n\n"
                "[Novedades de la versión] ✨\n\n"
                "🕹️ Como probalo?\n"
                "Só tes que abrir esta ligazón no teu dispositivo:\n\n"
                "👉 https://skateds.duckdns.org\n\n"
                "Se aínda non ves a actualización, agarda uns minutos e "
                "volve probalo. A actualización aplicarase automaticamente.\n\n"
                "💬 Queremos saber a túa opinión\n"
                "Próbao e cóntanos que che parece. Resúltache útil? "
                "Fáltache algo? Tes algunha idea para mellorar a xestión "
                "dos teus programas? Responde a este correo e cóntanolo. "
                "Lemos todos os comentarios.\n\n"
                "A por elas, goza da nova versión [PATIN]\n\n"
                "Un saúdo,\nO equipo de SkateDS\n"
                "A túa patinaxe, baixo control. 🏆\n"
            ),
        },
    },
    "errores": {
        "titular": {
            "es": "Problemas técnicos",
            "ca": "Problemes tècnics",
            "eu": "Arazo teknikoak",
            "gl": "Problemas técnicos",
        },
        "asunto": {
            "es": "⚠️ Aviso importante: estamos arreglando un problema en SkateDS",
            "ca": "⚠️ Avís important: estem arreglant un problema a SkateDS",
            "eu": "⚠️ Abisu garrantzitsua: SkateDS-en arazo bat konpontzen ari gara",
            "gl": "⚠️ Aviso importante: estamos arranxando un problema en SkateDS",
        },
        "cuerpo": {
            "es": (
                "Hola, [Nombre del usuario]:\n\n"
                "Te escribimos para informarte de que en estos momentos "
                "SkateDS está experimentando problemas técnicos que afectan "
                "al funcionamiento de la aplicación. [PATIN]\n\n"
                "Sabemos que esto puede afectar a tu trabajo diario, así que "
                "queremos darte toda la información clara y directa.\n\n"
                "🛠️ ¿Qué estamos haciendo?\n"
                "Nuestro equipo técnico ya ha identificado el origen del "
                "fallo y está trabajando con máxima prioridad para "
                "restablecer el servicio lo antes posible.\n\n"
                "Estado actual: 🚧 En proceso de reparación. (Queda menos)\n"
                "Tus datos: 🔒 Tu cuenta y toda tu información (programas, "
                "coreografías, música, reglamentos) están completamente a "
                "salvo. No te preocupes por nada.\n\n"
                "⏳ ¿Y ahora qué?\n"
                "No hace falta que hagas nada. Te volveremos a escribir en "
                "cuanto todo vuelva a funcionar con normalidad.\n\n"
                "Perdón por las molestias y gracias por tu paciencia. 🙏\n\n"
                "Gracias por confiar en SkateDS,\n"
                "El equipo técnico de SkateDS\n"
                "Tu patinaje, bajo control. 🏆\n"
            ),
            "ca": (
                "Hola, [Nombre del usuario]:\n\n"
                "T'escrivim per informar-te que en aquests moments SkateDS "
                "està experimentant problemes tècnics que afecten el "
                "funcionament de l'aplicació. [PATIN]\n\n"
                "Sabem que això pot afectar la teva feina diària, així que "
                "volem donar-te tota la informació clara i directa.\n\n"
                "🛠️ Què estem fent?\n"
                "El nostre equip tècnic ja ha identificat l'origen de la "
                "fallada i està treballant amb màxima prioritat per "
                "restablir el servei com més aviat millor.\n\n"
                "Estat actual: 🚧 En procés de reparació. (Queda poc)\n"
                "Les teves dades: 🔒 El teu compte i tota la teva informació "
                "(programes, coreografies, música, reglaments) estan "
                "completament fora de perill. No et preocupis per res.\n\n"
                "⏳ I ara què?\n"
                "No cal que facis res. Et tornarem a escriure quan tot "
                "torni a funcionar amb normalitat.\n\n"
                "Demanem disculpes per les molèsties i gràcies per la teva "
                "paciència. 🙏\n\n"
                "Gràcies per confiar en SkateDS,\n"
                "L'equip tècnic de SkateDS\n"
                "El teu patinatge, sota control. 🏆\n"
            ),
            "eu": (
                "Kaixo, [Nombre del usuario]:\n\n"
                "Mezu honetan SkateDS oraingoz arazo teknikoak ari direla "
                "jakinarazi nahi dizugu, aplikazioaren funtzionamenduari "
                "eragiten diotenak. [PATIN]\n\n"
                "Badakigu zure eguneroko lanari eragingo zaiola, beraz "
                "informazio argia eta zuzena eman nahi dizugu.\n\n"
                "🛠️ Zer ari gara egiten?\n"
                "Gure talde teknikoa dagoeneko hutsegitearen jatorria "
                "identifikatu du eta lehentasun handiarekin ari da lanean "
                "zerbitzua ahalik eta azkarren berrezartzeko.\n\n"
                "Egoera orain: 🚧 Konpontzen ari dira. (Gutxi falta)\n"
                "Zure datuak: 🔒 Zure kontua eta zure informazio guztia "
                "(programak, koreografiak, musika, araudiak) osorik gordeta "
                "daude. Ez kezkatu ezer.\n\n"
                "⏳ Eta orain zer?\n"
                "Ez duzu ezer egin behar. Guztia normaltasunarekin jaikitzen "
                "den bezain laster idatziko dizugu berriro.\n\n"
                "Barkatu eragindako molestak eta eskerrik asko zure "
                "pasientziagatik. 🙏\n\n"
                "Eskerrik asko SkateDS-en fidetzearren,\n"
                "SkateDS talde teknikoa\n"
                "Zure patinatzea, kontrolpean. 🏆\n"
            ),
            "gl": (
                "Ola, [Nombre del usuario]:\n\n"
                "Escribímosche para informarte de que nestes intres SkateDS "
                "está experimentando problemas técnicos que afectan ao "
                "funcionamento da aplicación. [PATIN]\n\n"
                "Sabemos que isto pode afectar ao teu traballo diario, así "
                "que queremos darte toda a información clara e directa.\n\n"
                "🛠️ Que estamos facendo?\n"
                "O noso equipo técnico xa identificou a orixe da falla e "
                "está traballando coa máxima prioridade para restablecer o "
                "servizo canto antes.\n\n"
                "Estado actual: 🚧 En proceso de reparación. (Queda menos)\n"
                "Os teus datos: 🔒 A túa conta e toda a túa información "
                "(programas, coreografías, música, regulamentos) están "
                "completamente a salvo. Non te preocupes por nada.\n\n"
                "⏳ E agora que?\n"
                "Non fai falta que fagas nada. Volveremos escribirche en "
                "canto todo volva funcionar con normalidade.\n\n"
                "Desculpa as molestias e grazas pola túa paciencia. 🙏\n\n"
                "Grazas por confiar en SkateDS,\n"
                "O equipo técnico de SkateDS\n"
                "A túa patinaxe, baixo control. 🏆\n"
            ),
        },
    },
    "reinicios": {
        "titular": {
            "es": "Reinicio programado",
            "ca": "Reinici programat",
            "eu": "Programatutako berrabiaraztea",
            "gl": "Reinicio programado",
        },
        "asunto": {
            "es": "🛠️ Aviso: pequeño mantenimiento programado hoy (10-15 min)",
            "ca": "🛠️ Avís: petit manteniment programat per avui (10-15 min)",
            "eu": "🛠️ Abisua: gaurko mantenude txiki programatua (10-15 min)",
            "gl": "🛠️ Aviso: pequena mantemento programado para hoxe (10-15 min)",
        },
        "cuerpo": {
            "es": (
                "Hola, [Nombre del usuario]:\n\n"
                "Te informamos de que hoy realizaremos un reinicio rutinario "
                "en nuestros servidores para aplicar mejoras de rendimiento "
                "y estabilidad en SkateDS. [PATIN]\n\n"
                "Para que puedas organizarte con tiempo, aquí tienes los "
                "detalles:\n\n"
                "⏰ ¿Cómo te afectará?\n"
                "• Horario previsto: Hoy, de [Hora inicio] a [Hora fin] "
                "([Zona horaria]).\n"
                "• Duración estimada: Unos 10-15 minutos (el tiempo justo "
                "para un calentamiento o un café ☕).\n"
                "• Impacto: Es posible que experimentes una breve "
                "desconexión o que la app tarde unos segundos más en cargar "
                "durante ese intervalo.\n\n"
                "💡 Un consejo rápido\n"
                "Si estás trabajando en algo importante (coreografías, "
                "listas de música, reglamentos...), guarda cualquier cambio "
                "unos minutos antes de la hora indicada. Pasado ese tiempo, "
                "todo volverá a funcionar con normalidad de forma "
                "automática. 🚀\n\n"
                "Gracias por tu comprensión,\n"
                "El equipo técnico de SkateDS\n"
                "Tu patinaje, bajo control. 🏆\n"
            ),
            "ca": (
                "Hola, [Nombre del usuario]:\n\n"
                "T'informem que avui farem un reinici rutinari als nostres "
                "servidors per aplicar millores de rendiment i establitat a "
                "SkateDS. [PATIN]\n\n"
                "Perquè puguis organitzar-te amb temps, aquí tens els "
                "detalls:\n\n"
                "⏰ Com t'afectarà?\n"
                "• Horari previst: Avui, de [Hora inicio] a [Hora fin] "
                "([Zona horaria]).\n"
                "• Durada estimada: Uns 10-15 minuts (el temps just per a un "
                "escalfament o un cafè ☕).\n"
                "• Impacte: És possible que experimentis una breu "
                "desconnexió o que l'app trigui uns segons més a carregar "
                "durant aquest interval.\n\n"
                "💡 Un consell ràpid\n"
                "Si estàs treballant en alguna cosa important "
                "(coreografies, llistes de música, reglaments...), desa "
                "qualsevol canvi uns minuts abans de l'hora indicada. Passat "
                "aquest temps, tot tornarà a funcionar amb normalitat de "
                "forma automàtica. 🚀\n\n"
                "Gràcies per la teva comprensió,\n"
                "L'equip tècnic de SkateDS\n"
                "El teu patinatge, sota control. 🏆\n"
            ),
            "eu": (
                "Kaixo, [Nombre del usuario]:\n\n"
                "Gaur zerbitzarietan etxebizitza-berrabiaraztea egingo "
                "dugula jakinarazi nahi dizugu, SkateDS-en errendimendu- "
                "eta egonkortasun-hobekuntzak aplikatzeko. [PATIN]\n\n"
                "Antolatze-lagungarri gisa, hemen dituzu xehetasunak:\n\n"
                "⏰ Nola eraging dizu?\n"
                "• Aurreikusitako ordutegia: Gaur, [Hora inicio]-tik "
                "[Hora fin]-ra ([Zona horaria]).\n"
                "• Iraupen estimatua: 10-15 minutu inguru (beroketarako edo "
                "kafe baterako tartea ☕).\n"
                "• Eragina: Baliteke deskonexio labur bat izatea edo "
                "aplikazioak segundo batzuk gehiago erostea kargatzeko tarte "
                "horretan.\n\n"
                "💡 Aholku azkar bat\n"
                "Zerbait garrantzitsuan (koreografietan, musika-zerrendetan, "
                "araudian...) ari bazara lanean, gorde edozein aldatu "
                "finkatutako minutuak baino lehen. Tarte hori igaro ostean, "
                "guztia bere kabuz berriz funtzionatuko da. 🚀\n\n"
                "Eskerrik asko zuren ulermenagatik,\n"
                "SkateDS talde teknikoa\n"
                "Zure patinatzea, kontrolpean. 🏆\n"
            ),
            "gl": (
                "Ola, [Nombre del usuario]:\n\n"
                "Infórmote de que hoxe imos realizar un reinicio rutineiro "
                "nos nosos servidores para aplicar melloras de rendemento e "
                "estabilidade en SkateDS. [PATIN]\n\n"
                "Para que te poidas organizar con tempo, aquí tes os "
                "detalles:\n\n"
                "⏰ Como che afectará?\n"
                "• Horario previsto: Hoxe, das [Hora inicio] ás [Hora fin] "
                "([Zona horaria]).\n"
                "• Duración estimada: Uns 10-15 minutos (o tempo xusto para "
                "un quentamento ou un café ☕).\n"
                "• Impacto: É posible que experimentes unha breve "
                "desconexión ou que a app tarde uns segundos máis en cargar "
                "durante ese intervalo.\n\n"
                "💡 Un consello rápido\n"
                "Se estás traballando en algo importante (coreografías, "
                "listas de música, regulamentos...), garda calquera cambio "
                "uns minutos antes da hora indicada. Pasado ese tempo, todo "
                "volverá a funcionar con normalidade de forma automática. 🚀\n\n"
                "Grazas pola túa comprensión,\n"
                "O equipo técnico de SkateDS\n"
                "A túa patinaxe, baixo control. 🏆\n"
            ),
        },
    },
}


IDIOMAS_CORREO = ("es", "ca", "eu", "gl")

# Pie de todos los envíos: la BAJA. Si alguien no quiere recibir más avisos,
# se da de baja con un enlace y el servidor lo apunta; a partir de ahí queda
# fuera de todos los envíos (y el administrador lo ve y puede darle el alta).
# Llamador a la acción de los avisos de NOVEDADES. Solo en ese tipo: en un
# aviso de caída o de mantenimiento un botón brillante desentona (y el
# usuario no tiene nada que pulsar si la app no va).
BOTON_NOVEDADES = {
    "es": "[PATIN] ACCEDER A SKATEDS",
    "ca": "[PATIN] ACCEDIR A SKATEDS",
    "eu": "[PATIN] SARTU SKATEDS-EN",
    "gl": "[PATIN] ACCEDER A SKATEDS",
}


# Nombre de ejemplo para la vista previa: se ve cómo queda el saludo con un
# nombre real, pero no es el de nadie.
TEXTO_PREVIA_NOMBRE = "Vecino"


PIE_BAJA = {
    # Texto que va al FINAL de todos los envíos, con el enlace de baja
    # detrás (el servidor lo añade). Está en los tres tipos de plantilla a
    # propósito: nadie debe quedar atrapado en una lista de correos.
    "es": (
        "\n---\nRecibes este correo porque tienes una cuenta en SkateDS. "
        "Si no quieres recibir más avisos, puedes darte de baja aquí: "
    ),
    "ca": (
        "\n---\nRebs aquest correu perquè tens un compte a SkateDS. Si "
        "no vols rebre més avisos, pots donar-te de baixa aquí: "
    ),
    "eu": (
        "\n---\nSkateDS-en kontu bat duzulako jaso duzu mezu elektroniko "
        "hau. Abisu gehiagorik jaso nahi ez baduzu, baja eman dezakezu "
        "hemen: "
    ),
    "gl": (
        "\n---\nRecibes este correo porque tes unha conta en SkateDS. Se "
        "non queres recibir máis avisos, podes darte de baixa aquí: "
    ),
}


def plantilla_correo(tipo, idioma):
    """La plantilla de un tipo en un idioma, con reserva en español."""
    pl = PLANTILLAS_CORREO.get(tipo) or {}
    idioma = idioma if idioma in IDIOMAS_CORREO else "es"
    salida = {}
    for campo in ("titular", "asunto", "cuerpo"):
        valores = pl.get(campo) or {}
        salida[campo] = valores.get(idioma) or valores.get("es") or ""
    return salida


def correo_html(titulo, texto, logo_url="", idioma="es", pie="", boton=None):
    """Envoltorio HTML de todos los correos que salen de la aplicación.

    Igual para todos: marca arriba (logo + nombre) y el cuerpo debajo, con el
    texto tal cual lo escribió el administrador, respetando sus saltos de
    línea y sus listas con «•».

    `boton` es el llamador a la acción de las novedades: {"texto": "[PATIN] ACCEDER
    A SKATEDS", "url": "https://..."}. Se pinta SOLO en ese tipo de mensaje,
    en un color corporativo sobrio (azul acero) y no en el neón de la app: un
    aviso de servidores caídos con un botón brillante desentona. El enlace
    sigue apareciendo además en texto plano, por si el cliente de correo
    bloquea las imágenes o los botones.

    El logo va por URL PÚBLICA, no como `data:` incrustado: Gmail (y otros)
    bloquean las imágenes `data:` por seguridad, así que el logo no se veía.
    La URL se calcula con `url_publica()`, que en producción da
    `https://skateds.duckdns.org` (la pasa el proxy); `/img/` se sirve sin
    sesión, así que la imagen carga siempre.

    `idioma` pone el `lang` del documento: con el catalán o el gallego, sin
    eso el corrector y el lector de pantalla del destinatario lo tratan como
    si fuera inglés.

    `pie` es el bloque de baja de avisos: en pequeño y en gris, al final, y
    con el enlace clicable (antes salía como texto suelto y había que
    copiarlo a mano)."""
    import html as _h
    import re as _re

    # El patín de ruedas propio (img/patin-ruedas-128.png): sustituye al
    # emoji ⛸️ (hielo), que no era el nuestro. Va por URL pública como el
    # logo: Gmail bloquea las imágenes data:. Tamaño emoji (~22px) alineado
    # con la línea (Albert, 19/12/2026). La URL base sale del logo_url si
    # viene, o de url_publica del caller vía el primer "/img/" conocido.
    patin_url = ""
    if logo_url and "/img/" in logo_url:
        patin_url = logo_url.split("/img/")[0] + "/img/patin-ruedas-128.png?v=2"
    patin_html = ""
    if patin_url:
        patin_html = (
            '<img src="' + _h.escape(patin_url) + '" width="22" height="22" '
            'alt="" style="display:inline;vertical-align:-4px;border:0;'
            'width:22px;height:22px">'
        )
    bloques = []
    if logo_url:
        bloques.append(
            '<img src="' + _h.escape(logo_url) + '" width="34" height="34" '
            'alt="" style="display:block;border:0;border-radius:7px">'
        )
    # La dirección de la app, para reconocerla dentro del texto y poner el
    # botón justo después (donde el destinatario la está leyendo).
    url_app = (boton or {}).get("url") or ""
    puestas_boton = False
    parrafos = []
    for linea in (texto or "").replace("\r\n", "\n").replace("\r", "\n").split("\n"):
        if linea.strip() == "":
            parrafos.append('<div style="height:10px"></div>')
            continue
        if linea.lstrip().startswith("\u2022"):
            parrafos.append(
                '<div style="margin:0 0 6px 14px">'
                + _h.escape(linea.strip())
                + "</div>"
            )
        else:
            # Si la línea contiene la dirección de la app, se convierte en
            # enlace clicable (y el botón va justo detrás, una sola vez).
            troceada = _h.escape(linea)
            if patin_html and "[PATIN]" in troceada:
                troceada = troceada.replace("[PATIN]", patin_html)
            if url_app and url_app in linea and not puestas_boton:
                enlace = (
                    '<a href="'
                    + _h.escape(url_app)
                    + '" style="color:#1d4e89;text-decoration:underline">'
                    + _h.escape(url_app)
                    + "</a>"
                )
                troceada = _h.escape(linea)
            if patin_html and "[PATIN]" in troceada:
                troceada = troceada.replace("[PATIN]", patin_html).replace(_h.escape(url_app), enlace)
                parrafos.append('<div style="margin:0 0 10px">' + troceada + "</div>")
                if boton and (boton.get("texto") or ""):
                    parrafos.append(
                        '<div style="margin:14px 0 16px">'
                        '<a href="' + _h.escape(url_app) + '" style="'
                        "display:inline-block;background:#2b5f9e;"
                        "color:#ffffff;text-decoration:none;font-weight:700;"
                        "font-size:15px;padding:13px 26px;"
                        'border-radius:9px">' + _h.escape(boton["texto"]).replace("[PATIN]", patin_html) + "</a></div>"
                    )
                    puestas_boton = True
            else:
                parrafos.append('<div style="margin:0 0 10px">' + troceada + "</div>")
    pie_html = ""
    if pie:
        # El enlace de baja, clicable: se pone al final del texto.
        m = _re.search(r"(https?://\S+)", pie)
        if m:
            url = m.group(1)
            pie_lindo = (
                pie[: m.start()]
                + '<a href="'
                + _h.escape(url)
                + '" style="color:#1d4e89;'
                'text-decoration:underline">' + _h.escape(url) + "</a>" + pie[m.end() :]
            )
            pie_html = (
                '<div style="margin-top:14px;padding-top:10px;'
                "border-top:1px solid #e2e5ee;font-size:11.5px;"
                'color:#7c8299">' + pie_lindo + "</div>"
            )
        else:
            pie_html = (
                '<div style="margin-top:14px;padding-top:10px;'
                "border-top:1px solid #e2e5ee;font-size:11.5px;"
                'color:#7c8299">' + _h.escape(pie) + "</div>"
            )
    lang = idioma if idioma in IDIOMAS_CORREO else "es"
    return "".join(
        [
            '<!DOCTYPE html><html lang="'
            + lang
            + '"><body style="margin:0;padding:0;background:#f2f4f8">',
            '<div style="max-width:560px;margin:0 auto;padding:22px 14px;',
            "font-family:system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;",
            'color:#1a1a2e;font-size:15px;line-height:1.55">',
            '<div style="display:flex;align-items:center;gap:10px;',
            "background:#ffffff;border:1px solid #dcdff0;border-radius:12px;",
            'padding:14px 16px;margin-bottom:14px">',
            "".join(bloques),
            '<div><div style="font-weight:800;font-size:18px">' + _h.escape(MARCA),
            '</div><div style="font-size:12.5px;color:#5a6280">'
            + _h.escape(titulo or "").replace("[PATIN]", patin_html),
            "</div></div></div>",
            '<div style="background:#ffffff;border:1px solid #dcdff0;',
            'border-radius:12px;padding:18px 20px">',
            "".join(parrafos),
            pie_html,
            "</div>",
            '<div style="text-align:center;font-size:11.5px;color:#7c8299;margin-top:14px">',
            _h.escape(MARCA) + " \u00b7 skateds.duckdns.org</div>",
            "</div></body></html>",
        ]
    )


def correo_enviar_bcc(destinos, asunto, cuerpo, html=None):
    """Envía UN mensaje a muchos destinatarios en COPIA OCULTA (CCO).

    Es el envío que pidió el administrador para los avisos generales: nadie ve
    las direcciones de los demás. Los destinatarios van en el SOBRE (to_addrs),
    no en una cabecera «Bcc» a la vista, y el «Para» muestra al propio remitente.
    Devuelve (ok, detalle), como correo_enviar."""
    cfg = smtp_leer()
    if not cfg:
        return False, "SMTP no configurado"
    if not isinstance(destinos, (list, tuple)) or not destinos:
        return False, "no hay destinatarios"
    limpios = []
    for d in destinos:
        vale, motivo = correo_destino_valido(d)
        if vale:
            limpios.append(str(d).strip())
        else:
            return False, ("destinatario no válido: %s (%s)" % (str(d)[:60], motivo))
    if not limpios:
        return False, "ningún destinatario válido"
    modo = smtp_modo(cfg)
    try:
        import smtplib
        from email.mime.text import MIMEText
        from email.mime.multipart import MIMEMultipart

        texto = cuerpo.replace("\r\n", "\n").replace("\r", "\n")
        if html:
            msg = MIMEMultipart("alternative")
            msg.attach(MIMEText(texto, "plain", "utf-8"))
            msg.attach(MIMEText(html, "html", "utf-8"))
        else:
            msg = MIMEText(texto, "plain", "utf-8")
        msg["Subject"] = asunto
        msg["From"] = correo_remitente_visible(cfg)
        msg["Reply-To"] = msg["From"]
        # «Para»: el propio remitente. Con copia oculta es lo correcto: si se
        # pusiera aquí una lista, todos verían a todos.
        msg["To"] = correo_remitente_visible(cfg)
        puerto = int(cfg.get("port") or (465 if modo == "ssl" else 587))
        if modo == "starttls":
            with smtplib.SMTP(cfg["host"], puerto, timeout=30) as s:
                s.ehlo()
                try:
                    s.starttls()
                    s.ehlo()
                except smtplib.SMTPException as e:
                    return False, (
                        "STARTTLS no disponible en %s:%s (%s). "
                        "Si el servidor pide SSL directo, hay que "
                        "usar el modo SSL en Admin → Correo."
                        % (cfg["host"], puerto, str(e)[:120])
                    )
                s.login(cfg["user"], cfg["password"])
                # to_addrs manda sobre las cabeceras: por aquí salen TODOS los
                # destinatarios sin que ninguno se entere de los otros.
                s.send_message(
                    msg,
                    from_addr=cfg.get("user") or cfg.get("from") or "",
                    to_addrs=limpios,
                )
        else:
            with smtplib.SMTP_SSL(cfg["host"], puerto, timeout=30) as s:
                s.login(cfg["user"], cfg["password"])
                s.send_message(
                    msg,
                    from_addr=cfg.get("user") or cfg.get("from") or "",
                    to_addrs=limpios,
                )
        return True, ""
    except Exception as e:
        return False, _smtp_error_seguro(e, cfg)


def correo_enviar_individual_lote(items, asunto):
    """Envía UN mensaje por destinatario, cada uno con SU texto.

    Es la única forma de dar a cada persona su enlace de baja personal sin
    romper la privacidad: no hay lista de copia oculta (no hay un «Para» con
    varias direcciones dentro), sino un mensaje independiente por cuenta,
    todos por la MISMA conexión SMTP —abrirlo y cerrarla veinte veces tarda
    veinte veces más y algunos servidores lo cuentan como abuso—.

    `items`: lista de {email, cuerpo, html}. Devuelve (enviados, fallos), con
    los fallos como lista de (correo, motivo).
    """
    cfg = smtp_leer()
    if not cfg:
        return 0, [("", "SMTP no configurado")]
    if not isinstance(items, (list, tuple)) or not items:
        return 0, [("", "no hay destinatarios")]
    preparados, fallos, vistos = [], [], set()
    for it in items:
        email = str((it or {}).get("email") or "").strip()
        vale, motivo = correo_destino_valido(email)
        if not vale:
            fallos.append((email[:60], "dirección no válida: " + motivo))
            continue
        if email in vistos:  # el mismo correo dos veces: se manda una
            continue
        vistos.add(email)
        preparados.append(
            (
                email,
                str((it or {}).get("cuerpo") or ""),
                str((it or {}).get("html") or ""),
            )
        )
    if not preparados:
        return 0, fallos or [("", "ningún destinatario válido")]
    modo = smtp_modo(cfg)
    enviados = 0
    try:
        import smtplib

        puerto = int(cfg.get("port") or (465 if modo == "ssl" else 587))
        if modo == "starttls":
            with smtplib.SMTP(cfg["host"], puerto, timeout=30) as s:
                s.ehlo()
                try:
                    s.starttls()
                    s.ehlo()
                except smtplib.SMTPException as e:
                    return 0, (
                        [
                            (
                                "",
                                "STARTTLS no disponible en %s:%s (%s)"
                                % (cfg["host"], puerto, str(e)[:120]),
                            )
                        ]
                        + fallos
                    )
                s.login(cfg["user"], cfg["password"])
                for email, cuerpo, html in preparados:
                    ok, err = _smtp_uno(s, email, asunto, cuerpo, cfg, html)
                    if ok:
                        enviados += 1
                    else:
                        fallos.append((email[:60], err))
        else:
            with smtplib.SMTP_SSL(cfg["host"], puerto, timeout=30) as s:
                s.login(cfg["user"], cfg["password"])
                for email, cuerpo, html in preparados:
                    ok, err = _smtp_uno(s, email, asunto, cuerpo, cfg, html)
                    if ok:
                        enviados += 1
                    else:
                        fallos.append((email[:60], err))
        return enviados, fallos
    except Exception as e:
        # El error general se guarda como una entrada más del mismo
        # formato (correo, motivo). Si se colara como texto suelto, el
        # que lo lea esperando dos campos reventaría justo cuando más
        # importa explicar qué ha pasado.
        return enviados, fallos + [("", _smtp_error_seguro(e, cfg))]


def _smtp_uno(conn, destino, asunto, cuerpo, cfg, html=""):
    """Manda UN mensaje por una conexión SMTP ya abierta."""
    try:
        from email.mime.text import MIMEText
        from email.mime.multipart import MIMEMultipart

        texto = cuerpo.replace("\r\n", "\n").replace("\r", "\n")
        if html:
            msg = MIMEMultipart("alternative")
            msg.attach(MIMEText(texto, "plain", "utf-8"))
            msg.attach(MIMEText(html, "html", "utf-8"))
        else:
            msg = MIMEText(texto, "plain", "utf-8")
        msg["Subject"] = asunto
        msg["From"] = correo_remitente_visible(cfg)
        msg["Reply-To"] = msg["From"]
        msg["To"] = destino
        conn.send_message(msg)
        return True, ""
    except Exception as e:
        return False, _smtp_error_seguro(e, cfg)


def correo_enviar(destino, asunto, cuerpo, html=None):
    """Envía un email con SMTP (smtp.json). Devuelve (ok, detalle).

    Si se pasa `html`, el mensaje lleva las dos versiones (texto y HTML) para
    que se lea bien en Gmail de escritorio y en el móvil. El asunto y el cuerpo
    van TAL CUAL: aquí no se recorta nada, así que no puede aparecer el
    «Copia correcta. 2 archivos su…» que llegaba antes."""
    cfg = smtp_leer()
    if not cfg:
        return False, "SMTP no configurado"
    modo = smtp_modo(cfg)
    vale, motivo = correo_destino_valido(destino)
    if not vale:
        return False, (
            "destinatario no válido (%s): %s. Se configura en "
            "Administración → Usuarios, en el correo del "
            "administrador." % (str(destino)[:60], motivo)
        )
    try:
        import smtplib
        from email.mime.text import MIMEText
        from email.mime.multipart import MIMEMultipart

        texto = cuerpo.replace("\r\n", "\n").replace("\r", "\n")
        if html:
            # multipart/alternative: el lector elige la parte que sepa mostrar.
            msg = MIMEMultipart("alternative")
            msg.attach(MIMEText(texto, "plain", "utf-8"))
            msg.attach(MIMEText(html, "html", "utf-8"))
        else:
            msg = MIMEText(texto, "plain", "utf-8")
        msg["Subject"] = asunto
        msg["From"] = correo_remitente_visible(cfg)
        msg["Reply-To"] = msg["From"]
        msg["To"] = destino
        puerto = int(cfg.get("port") or (465 if modo == "ssl" else 587))
        if modo == "starttls":
            with smtplib.SMTP(cfg["host"], puerto, timeout=30) as s:
                # `ehlo()` antes de nada: sin él, STARTTLS falla con
                # «STARTTLS extension not supported» en servidores que lo
                # ofrecen solo con EHLO advertising.
                s.ehlo()
                try:
                    s.starttls()
                    s.ehlo()
                except smtplib.SMTPException as e:
                    return False, (
                        "STARTTLS no disponible en %s:%s (%s). "
                        "Si el servidor pide SSL directo, hay que "
                        "usar el modo SSL en Admin → Correo."
                        % (cfg["host"], puerto, str(e)[:120])
                    )
                s.login(cfg["user"], cfg["password"])
                s.send_message(msg)
        else:
            with smtplib.SMTP_SSL(cfg["host"], puerto, timeout=30) as s:
                s.login(cfg["user"], cfg["password"])
                s.send_message(msg)
        return True, ""
    except Exception as e:
        return False, _smtp_error_seguro(e, cfg)


# ---------------- sesiones ----------------


def _bloqueado(clave="login"):
    # Auditoría 2026-12-21: antes el contador era GLOBAL — 10 fallos de
    # cualquiera bloqueaban el acceso a todo el mundo (incluido el admin)
    # durante 2 minutos. Ahora se cuenta por clave (IP+usuario en login,
    # IP en claves Pro), así un ataque solo se bloquea a sí mismo.
    with _FALLOS_LOCK:
        reg = _FALLOS.get(clave) or {}
        return time.time() < reg.get("hasta", 0.0)


def _anotar_fallo(clave="login"):
    with _FALLOS_LOCK:
        # Poda ocasional para que el dict no crezca sin fin con IPs nuevas.
        if len(_FALLOS) > 500:
            ahora = time.time()
            for k in [k for k, v in _FALLOS.items() if v.get("hasta", 0) < ahora]:
                del _FALLOS[k]
        reg = _FALLOS.setdefault(clave, {"n": 0, "hasta": 0.0})
        reg["n"] += 1
        if reg["n"] >= BLOQUEO_FALLOS:
            reg["hasta"] = time.time() + BLOQUEO_SEGUNDOS
            reg["n"] = 0


def _limpiar_fallos(clave="login"):
    with _FALLOS_LOCK:
        _FALLOS.pop(clave, None)


RUTA_SESIONES = os.path.join(DATOS, "sesiones.json")


def _cargar_sesiones():
    """Lee las sesiones guardadas. Las caducadas se descartan."""
    try:
        with open(RUTA_SESIONES, "r", encoding="utf-8") as f:
            datos = json.load(f)
    except Exception:
        return
    ahora = time.time()
    # Formato v2: {"v": 2, "sesiones": {hash_del_token: sesión}}. El formato
    # antiguo era el dict directo con el TOKEN EN CLARO como clave; al
    # leerlo se pasa a hash y se reescribe: las sesiones abiertas siguen
    # valiendo y el fichero deja de contener tokens utilizables.
    es_v2 = isinstance(datos, dict) and datos.get("v") == 2
    crudas = datos.get("sesiones") if es_v2 else datos
    if not isinstance(crudas, dict):
        crudas = {}
    # Migración de sesiones legacy con usuario vacío. Se guarda en el acto:
    # si no, en el próximo reinicio se generaría OTRO anon_ distinto y los
    # proyectos de esa sesión quedarían huérfanos (mis_proyectos_de filtra
    # por el nombre exacto).
    migradas = 0 if es_v2 else 1
    for token, ses in list(crudas.items()):
        if (
            isinstance(ses, dict)
            and ses.get("usuario") == ""
            and not ses.get("migrado", False)
        ):
            ses["usuario"] = "anon_" + secrets.token_hex(6)
            ses["migrado"] = True
            migradas += 1
    with _SESION_LOCK:
        for token, ses in crudas.items():
            if isinstance(ses, dict) and ses.get("caduca", 0) > ahora:
                SESIONES[token if es_v2 else _hash_secreto(token)] = ses
    if migradas:
        _guardar_sesiones()  # persiste la migración (y purga caducadas)


def _guardar_sesiones():
    """Vuelca las sesiones al disco (para que sobrevivan al reinicio)."""
    try:
        with _SESION_LOCK:
            copia = dict(SESIONES)
        tmp = RUTA_SESIONES + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump({"v": 2, "sesiones": copia}, f)
        os.replace(tmp, RUTA_SESIONES)
        try:
            os.chmod(RUTA_SESIONES, 0o600)
        except Exception:
            pass
    except Exception:
        pass  # si el disco falla, la sesión sigue solo en memoria


def _nueva_sesion(rol, usuario="", usuario_id=None):
    # Si no hay usuario, se inventa uno único por sesión: así "free" y "pro" sin
    # login NO comparten el mismo espacio "anónimo". Cada sesión anónima tiene
    # su propio nombre (un UUID corto), y `mis_proyectos_de` filtra por ese
    # nombre. Así dos personas en modo prueba no se ven los proyectos entre sí.
    if not usuario:
        usuario = "anon_" + secrets.token_hex(8)
    token = secrets.token_hex(32)
    with _SESION_LOCK:
        SESIONES[_hash_secreto(token)] = {
            "caduca": time.time() + SES_DIAS * 86400,
            "rol": rol,
            "usuario": usuario,
            "usuario_id": usuario_id,
        }
    _guardar_sesiones()
    return token


def _borrar_sesion(token):
    with _SESION_LOCK:
        SESIONES.pop(_hash_secreto(token), None)
    _guardar_sesiones()


# ---------------- Acceso con proveedores externos (Google, Apple, Microsoft) ----------------
#
# OAuth 2.0 + OIDC de verdad, con `state`, `nonce` y PKCE (S256). El
# intercambio del código y la validación del id_token se hacen EN EL SERVIDOR:
# el navegador nunca manda identidad, sólo el código que le dio el proveedor.
#
# Cada proveedor se activa por separado y arranca DESACTIVADO. Sin Client ID
# no hay acceso que funcione: la interfaz dice el estado y qué falta, y el
# acceso tradicional y el Free siguen disponibles igual.
#
# La firma del id_token se comprueba con la biblioteca estándar de Python
# (RSASSA-PKCS1-v1_5 con SHA-256). Es a propósito: en la Raspberry la imagen
# sólo trae el python3 del sistema, y ni `cryptography` ni `PyJWT` están ahí.
# Añadir una dependencia para esto rompería el despliegue.

OIDC_PROVEEDORES = {
    "google": {
        "nombre": "Google",
        "iss": "https://accounts.google.com",
        "auth": "https://accounts.google.com/o/oauth2/v2/auth",
        "token": "https://oauth2.googleapis.com/token",
        "jwks": "https://www.googleapis.com/oauth2/v3/certs",
        # Lo mínimo: «openid email». Cuanto menos se pide, menos se guarda.
        "scope": "openid email",
    },
    "apple": {
        "nombre": "Apple",
        "iss": "https://appleid.apple.com",
        "auth": "https://appleid.apple.com/auth/authorize",
        "token": "https://appleid.apple.com/auth/token",
        "jwks": "https://appleid.apple.com/auth/keys",
        "scope": "openid email name",
    },
    "microsoft": {
        "nombre": "Microsoft",
        # «common» admite cuentas personales y de trabajo/escuela. El emisor
        # NO es un inquilino fijo: Microsoft firma con el inquilino de la
        # cuenta que entra. Para personales es siempre este GUID (el inquilino
        # «consumers»); para trabajo/escuela, el de su directorio. Validar
        # contra un único GUID dejaba fuera a todas las cuentas que no fueran
        # personales, así que la comprobación está en
        # `oidc_iss_valido` y acepta los dos.
        "iss": "https://login.microsoftonline.com/common/v2.0",
        "auth": "https://login.microsoftonline.com/common/oauth2/v2.0/authorize",
        "token": "https://login.microsoftonline.com/common/oauth2/v2.0/token",
        "jwks": "https://login.microsoftonline.com/common/discovery/v2.0/keys",
        "scope": "openid email profile",
        # «common» = personales + cualquier inquilino (lo configurado en Entra).
        "ms_tipo": "common",
    },
}
# Tipos de cuenta de Microsoft que se aceptan: «common» (todas),
# «consumers» (personales) y «organizations» (trabajo o escuela).
OIDC_MS_TIPOS = ("common", "consumers", "organizations")
# Inquilino de las cuentas personales de Microsoft. Un id_token de una cuenta
# Hotmail/Outlook llega con este emisor; no es negociable ni depende de la app.
OIDC_MS_CONSUMERS_TID = "9188040d-6c67-4c5b-b112-36a304b66dad"
OIDC_ESTADO_MINUTOS = 10

# Estados pendientes de un acceso en curso (state -> nonce, verificador PKCE,
# a qué cuenta vincular). En memoria a propósito: vive 10 minutos y si el
# servidor se reinicia a mitad, lo correcto es empezar el acceso de nuevo.
_OIDC_LOCK = threading.Lock()
OIDC_PENDIENTES = {}


# -------------------------------------------------------------------------
# Google Drive para las copias de seguridad (OAuth con la cuenta personal)
#
# Es una autorización DISTINTA del acceso con Google (OIDC): allí se identifica
# un usuario para entrar en la app, aquí se autoriza a la app a usar el Drive
# del administrador para subir copias. No comparten configuración ni tokens,
# solo la carpeta de datos.
#
# Decide esto: el contenedor de OuiHeberg no tiene navegador ni consola (solo
# SFTP), así que el flujo normal de `rclone authorize` no puede completarse
# allí. Con este flujo el consentimiento se abre en el navegador del
# administrador y Google devuelve la autorización a la propia app
# (https://…/api/admin/drive/callback), que es quien canjea el código por el
# token EN EL SERVIDOR. El token no existe en ningún otro sitio.
# -------------------------------------------------------------------------
DRIVE_AUTH = "https://accounts.google.com/o/oauth2/v2/auth"
# El endpoint real de Google. Se puede cambiar por variable de entorno SOLO
# para las pruebas de extremo a extremo (un Google de mentira en local); en
# producción nadie la define y sigue siendo el de Google.
DRIVE_TOKEN_URL = (
    os.environ.get("MDS_DRIVE_TOKEN_URL") or "https://oauth2.googleapis.com/token"
)
DRIVE_REVOCAR_URL = "https://oauth2.googleapis.com/revoke"
# Ámbito MÍNIMO: con drive.file la aplicación solo ve los ficheros que ella
# misma ha creado en Drive. No puede leer el resto de la unidad, que es lo
# que se necesita para subir, verificar y purgar copias propias.
DRIVE_SCOPE = "https://www.googleapis.com/auth/drive.file"
DRIVE_REMOTO = "drive"  # nombre del remoto dentro de rclone.conf
ARCHIVO_DRIVE_CLIENTE = _d("drive_cliente.json")  # client_id + client_secret
ARCHIVO_DRIVE_TOKEN = _d("drive_token.json")  # token de la cuenta
ARCHIVO_DRIVE_PEND = _d("drive_pendiente.json")  # state + verificador PKCE
ARCHIVO_RCLONE_CONF = _d("rclone.conf")  # lo que lee backup.py
DRIVE_ESTADO_MINUTOS = 10


def _datos_json_leer(ruta):
    """Lee un JSON de datos. Devuelve None si no está o no se puede leer."""
    try:
        with open(ruta, "r", encoding="utf-8") as f:
            d = json.load(f)
        return d if isinstance(d, dict) else None
    except (OSError, ValueError):
        return None


def _datos_json_guardar(ruta, d):
    """Escribe un JSON de datos de forma atómica y con permisos 0600.

    Aquí viven credenciales: se escribe a un temporal, se le ponen los
    permisos ANTES de hacer el rename (para que nunca exista una versión
    legible por otros) y se sustituye de golpe."""
    tmp = ruta + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(d, f, ensure_ascii=False, indent=1)
    try:
        os.chmod(tmp, 0o600)
    except OSError:
        pass
    os.replace(tmp, ruta)
    try:
        os.chmod(ruta, 0o600)
    except OSError:
        pass


def drive_cliente():
    """Credenciales del cliente OAuth (las crea el administrador en Google).

    Sin ellas no se puede empezar: no se inventa ninguna. Nunca salen por un
    endpoint: solo se informa de si están o no."""
    d = _datos_json_leer(ARCHIVO_DRIVE_CLIENTE) or {}
    cid = str(d.get("client_id") or "").strip()
    sec = str(d.get("client_secret") or "").strip()
    return {"client_id": cid, "client_secret": sec} if cid and sec else {}


def drive_guardar_cliente(client_id, client_secret):
    _datos_json_guardar(
        ARCHIVO_DRIVE_CLIENTE, {"client_id": client_id, "client_secret": client_secret}
    )


def drive_token():
    """Token de la cuenta del administrador, o None si no está autorizada."""
    d = _datos_json_leer(ARCHIVO_DRIVE_TOKEN)
    if not d or not str(d.get("refresh_token") or "").strip():
        return None
    return d


def drive_guardar_token(d):
    _datos_json_guardar(ARCHIVO_DRIVE_TOKEN, d)


def drive_caduca(tok):
    """Fecha legible de caducidad del acceso, o "" si no se puede saber."""
    exp = str((tok or {}).get("expiry") or "")
    if not exp:
        return ""
    try:
        import datetime

        limpio = exp.strip().rstrip("Z")
        return limpio.replace("T", " ")[:19]
    except Exception:
        return ""


def drive_estado():
    """Lo que ve el panel. Nunca incluye secretos."""
    tok = drive_token()
    cli = drive_cliente()
    return {
        "cliente": bool(cli),
        "conectado": bool(tok),
        "caduca": drive_caduca(tok),
        "ambito": DRIVE_SCOPE,
        "remoto": DRIVE_REMOTO,
        "ruta_conf": ARCHIVO_RCLONE_CONF,
        "conf": os.path.isfile(ARCHIVO_RCLONE_CONF),
        "pendiente": os.path.isfile(ARCHIVO_DRIVE_PEND),
        "destino_sugerido": "%s:skateds" % DRIVE_REMOTO,
    }


def drive_iniciar(headers, sesion=None):
    """Empieza la autorización: devuelve la URL de consentimiento de Google.

    Se guarda el `state`, el verificador PKCE y LA SESIÓN QUE LA EMPEZÓ en
    datos/ (0600). El state aleatorio solo demuestra que la vuelta es de una
    autorización nuestra; no demuestra que la complete quien la empezó. Sin la
    sesión atada, otra sesión de administrador (o una pestaña en la que se ha
    cerrado y abierto sesión) podría terminar el paso y llevarse la conexión de
    Google Drive. En memoria no sirve: el navegador puede tardar y el servidor
    se reinicia, pero 10 minutos de margen bastan para volver a empezar."""
    cli = drive_cliente()
    if not cli:
        return {"ok": False, "error": _msg("oidc_sin_credencial", headers)}
    ses = sesion or {}
    if not ses.get("usuario_id"):
        # Sin sesión válida no se empieza: así ninguna vuelta anónima puede
        # aprovecharse de un estado que otra sesión dejó a medias.
        return {"ok": False, "error": _msg("sin_sesion", headers)}
    estado = secrets.token_urlsafe(24)
    verificador = secrets.token_urlsafe(48)
    _datos_json_guardar(
        ARCHIVO_DRIVE_PEND,
        {
            "state": estado,
            "verificador": verificador,
            "expira": time.time() + DRIVE_ESTADO_MINUTOS * 60,
            "usuario_id": str(ses.get("usuario_id") or ""),
            # El token de LA sesión concreta, no de la cuenta: dos sesiones del
            # mismo administrador son dos sesiones.
            "sesion_token": str(ses.get("sesion_token") or ""),
        },
    )
    params = {
        "client_id": cli["client_id"],
        "redirect_uri": url_publica(headers) + "/api/admin/drive/callback",
        "response_type": "code",
        # Ámbito mínimo y, para cuentas personales, `prompt=consent` más
        # `access_type=offline`: sin eso Google no devuelve refresh_token y
        # la copia dejaría de funcionar al caducar el acceso (1 hora).
        "scope": DRIVE_SCOPE,
        "state": estado,
        "code_challenge": oidc_pkce(verificador),
        "code_challenge_method": "S256",
        "access_type": "offline",
        "prompt": "consent",
    }
    return {"ok": True, "url": DRIVE_AUTH + "?" + urllib.parse.urlencode(params)}


def _drive_token_intercambio(params):
    """POST al endpoint de tokens de Google. Devuelve (dict, error)."""
    pet = urllib.request.Request(
        DRIVE_TOKEN_URL,
        data=urllib.parse.urlencode(params).encode("utf-8"),
        headers={"Content-Type": "application/x-www-form-urlencoded"},
    )
    try:
        with urllib.request.urlopen(pet, timeout=25, context=_SSL) as r:
            d = json.loads(r.read().decode("utf-8", "replace"))
        if not isinstance(d, dict) or "access_token" not in d:
            return None, "Google no ha devuelto un token utilizable"
        return d, ""
    except urllib.error.HTTPError as e:
        try:
            det = json.loads(e.read().decode("utf-8", "replace"))
            det = det.get("error_description") or det.get("error") or ""
        except Exception:
            det = ""
        return None, "Google ha rechazado la autorización%s" % (
            ": " + str(det)[:120] if det else ""
        )
    except Exception as e:
        return None, "no se ha podido hablar con Google (%s)" % str(e)[:100]


def drive_callback(code, state, headers, sesion=None):
    """Vuelta de Google: comprueba el state y canjea el código EN EL SERVIDOR."""
    if not code:
        return {"ok": False, "error": _msg("oidc_sin_codigo", headers)}
    if not state:
        return {"ok": False, "error": _msg("oidc_sin_state", headers)}
    pend = _datos_json_leer(ARCHIVO_DRIVE_PEND)
    if not pend or str(pend.get("state") or "") != state:
        return {"ok": False, "error": _msg("oidc_state_mal", headers)}
    # La sesión que vuelve tiene que SER la que empezó. Sin esto, el state
    # aleatorio protege de un código inventado pero no de que otra sesión de
    # administrador complete el paso y se quede con la conexión.
    ses = sesion or {}
    if (
        not ses.get("usuario_id")
        or str(ses.get("sesion_token") or "") != str(pend.get("sesion_token") or "")
        or str(ses.get("usuario_id") or "") != str(pend.get("usuario_id") or "")
    ):
        return {"ok": False, "error": _msg("oidc_sesion_cambio", headers)}
    if float(pend.get("expira") or 0) < time.time():
        try:
            os.remove(ARCHIVO_DRIVE_PEND)
        except OSError:
            pass
        return {"ok": False, "error": _msg("oidc_caducada", headers)}
    cli = drive_cliente()
    if not cli:
        return {"ok": False, "error": _msg("oidc_sin_credencial2", headers)}
    tok, err = _drive_token_intercambio(
        {
            "grant_type": "authorization_code",
            "code": code,
            "redirect_uri": url_publica(headers) + "/api/admin/drive/callback",
            "client_id": cli["client_id"],
            "client_secret": cli["client_secret"],
            "code_verifier": str(pend.get("verificador") or ""),
        }
    )
    if not tok:
        return {"ok": False, "error": err}
    # Se guarda lo que hace falta para rclone: acceso, refresco y caducidad.
    guardar = {
        "access_token": str(tok.get("access_token") or ""),
        "refresh_token": str(tok.get("refresh_token") or ""),
        "token_type": str(tok.get("token_type") or "Bearer"),
        "scope": str(tok.get("scope") or DRIVE_SCOPE),
        "expiry": drive_expiry(tok.get("expires_in")),
        "cuenta": "personal",  # informativo; nunca se muestra el correo
    }
    # Si Google no manda refresh_token (pasa si ya se autorizó antes sin
    # prompt=consent) se conserva el que hubiera, que es el que importa.
    if not guardar["refresh_token"]:
        viejo = drive_token() or {}
        guardar["refresh_token"] = str(viejo.get("refresh_token") or "")
    if not guardar["refresh_token"]:
        return {"ok": False, "error": _msg("oidc_sin_permiso", headers)}
    drive_guardar_token(guardar)
    try:
        os.remove(ARCHIVO_DRIVE_PEND)
    except OSError:
        pass
    err = drive_escribir_conf()
    if err:
        return {"ok": False, "error": err}
    return {"ok": True, "conectado": True}


def drive_expiry(expires_in):
    """Caducidad en el formato que usa rclone (RFC3339 en UTC)."""
    import datetime

    try:
        seg = float(expires_in or 3600)
    except (TypeError, ValueError):
        seg = 3600.0
    cuando = datetime.datetime.now(datetime.timezone.utc) + datetime.timedelta(
        seconds=seg
    )
    return cuando.strftime("%Y-%m-%dT%H:%M:%SZ")


def drive_refrescar():
    """Renueva el acceso con el refresh_token. Devuelve (token, error)."""
    tok = drive_token()
    if not tok:
        return None, "no hay ninguna cuenta autorizada"
    cli = drive_cliente()
    if not cli:
        return None, "falta la credencial del cliente OAuth"
    nuevo, err = _drive_token_intercambio(
        {
            "grant_type": "refresh_token",
            "refresh_token": tok["refresh_token"],
            "client_id": cli["client_id"],
            "client_secret": cli["client_secret"],
        }
    )
    if not nuevo:
        # Un refresh_token revocado o caducado deja la cuenta inservible: se
        # borra para que el panel lo diga claro en vez de reintentar siempre.
        try:
            os.remove(ARCHIVO_DRIVE_TOKEN)
        except OSError:
            pass
        return None, err + " (habrá que volver a autorizar)"
    tok["access_token"] = str(nuevo.get("access_token") or "")
    if nuevo.get("refresh_token"):
        tok["refresh_token"] = str(nuevo["refresh_token"])
    if nuevo.get("expires_in"):
        tok["expiry"] = drive_expiry(nuevo["expires_in"])
    if nuevo.get("scope"):
        tok["scope"] = str(nuevo["scope"])
    drive_guardar_token(tok)
    # El conf de rclone lleva el token de acceso: se reescribe para que lo que
    # hay en disco sea lo que está en vigor. (rclone también sabría renovar
    # solo con el refresh_token, pero así no queda nada desfasado.)
    err = drive_escribir_conf()
    return tok, ""


def drive_token_vivo():
    """Acceso en vigor, renovándolo si hace falta. Devuelve (bool, error)."""
    tok = drive_token()
    if not tok:
        return False, "no hay ninguna cuenta autorizada"
    exp = drive_caduca(tok)
    if exp:
        try:
            import datetime

            cuando = datetime.datetime.strptime(exp, "%Y-%m-%d %H:%M:%S")
            if (cuando - datetime.datetime.utcnow()).total_seconds() < 120:
                tok, err = drive_refrescar()
                if not tok:
                    return False, err
        except Exception:
            pass
    return True, ""


def drive_escribir_conf():
    """Escribe/actualiza el remoto [drive] en datos/rclone.conf.

    Se usa configparser y se vuelve a escribir TODO el fichero para no
    llevarse por delante otros remotos que hubiera. El token va dentro del
    conf porque es donde rclone lo busca; por eso el fichero entero se queda
    en 0600 dentro de datos/."""
    tok = drive_token()
    cli = drive_cliente()
    if not tok or not cli:
        return "no hay cuenta autorizada o falta la credencial del cliente"
    conf = configparser.ConfigParser()
    if os.path.isfile(ARCHIVO_RCLONE_CONF):
        try:
            with open(ARCHIVO_RCLONE_CONF, "r", encoding="utf-8") as f:
                conf.read_file(f)
        except Exception:
            conf = configparser.ConfigParser()
    if not conf.has_section(DRIVE_REMOTO):
        conf.add_section(DRIVE_REMOTO)
    conf.set(DRIVE_REMOTO, "type", "drive")
    conf.set(DRIVE_REMOTO, "scope", str(tok.get("scope") or DRIVE_SCOPE))
    conf.set(DRIVE_REMOTO, "client_id", cli["client_id"])
    conf.set(DRIVE_REMOTO, "client_secret", cli["client_secret"])
    conf.set(
        DRIVE_REMOTO,
        "token",
        json.dumps(
            {
                "access_token": tok.get("access_token") or "",
                "token_type": tok.get("token_type") or "Bearer",
                "refresh_token": tok.get("refresh_token") or "",
                "expiry": tok.get("expiry") or "",
            }
        ),
    )
    tmp = ARCHIVO_RCLONE_CONF + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        conf.write(f)
    try:
        os.chmod(tmp, 0o600)
    except OSError:
        pass
    os.replace(tmp, ARCHIVO_RCLONE_CONF)
    try:
        os.chmod(ARCHIVO_RCLONE_CONF, 0o600)
    except OSError:
        pass
    return ""


def drive_revocar():
    """Desvincula la cuenta: revoca en Google y borra lo local.

    La credencial del cliente se queda (la ha puesto el administrador y se
    puede reutilizar); lo que se borra es el token y el remoto del conf."""
    tok = drive_token() or {}
    if tok.get("access_token"):
        try:
            pet = urllib.request.Request(
                DRIVE_REVOCAR_URL
                + "?token="
                + urllib.parse.quote(str(tok["access_token"])),
                method="POST",
            )
            with urllib.request.urlopen(pet, timeout=20, context=_SSL) as r:
                r.read()
        except Exception:
            pass  # si Google no responde, se borra igualmente lo local
    for ruta in (ARCHIVO_DRIVE_TOKEN,):
        try:
            os.remove(ruta)
        except OSError:
            pass
    # El remoto [drive] sale del conf; el resto del fichero se conserva.
    conf = configparser.ConfigParser()
    if os.path.isfile(ARCHIVO_RCLONE_CONF):
        try:
            with open(ARCHIVO_RCLONE_CONF, "r", encoding="utf-8") as f:
                conf.read_file(f)
        except Exception:
            conf = configparser.ConfigParser()
    if conf.has_section(DRIVE_REMOTO):
        conf.remove_section(DRIVE_REMOTO)
        tmp = ARCHIVO_RCLONE_CONF + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            conf.write(f)
        try:
            os.chmod(tmp, 0o600)
        except OSError:
            pass
        os.replace(tmp, ARCHIVO_RCLONE_CONF)
    return {"ok": True, "conectado": False}


def drive_comprobar(cabeceras=None):
    """Comprueba la conexión real con Drive usando rclone y el conf escrito."""
    if not drive_token():
        return {"ok": False, "error": _msg("oidc_sin_cuenta", cabeceras)}
    if not os.path.isfile(ARCHIVO_RCLONE_CONF):
        return {"ok": False, "error": _msg("oidc_sin_rclone", cabeceras)}
    import backup

    codigo, salida, err = backup._leer_mando(
        ["rclone", "about", DRIVE_REMOTO + ":"], timeout=60
    )
    if codigo != 0:
        return {
            "ok": False,
            "error": (
                "rclone no ha podido hablar con Drive: %s"
                % (err or salida or "sin detalle")
            )[:200],
        }
    return {"ok": True, "detalle": (salida or "").split("\n")[0][:120]}


def oidc_pkce(verificador):
    """code_challenge S256: SHA-256 del verificador, en base64url."""
    return oidc_b64url(hashlib.sha256(verificador.encode("ascii")).digest())


def oidc_b64url_datos(txt):
    """Decodifica base64url sin relleno, como viene en JWT y JWKS."""
    if isinstance(txt, str):
        txt = txt.encode("ascii")
    return base64.urlsafe_b64decode(txt + b"=" * (-len(txt) % 4))


def oidc_b64url(txt):
    if isinstance(txt, str):
        txt = txt.encode("utf-8")
    return base64.urlsafe_b64encode(txt).rstrip(b"=").decode("ascii")


def oidc_leer():
    try:
        with open(ARCHIVO_OIDC, "r", encoding="utf-8") as f:
            d = json.load(f)
    except (OSError, ValueError):
        d = {}
    if not isinstance(d, dict):
        d = {}
    for p in OIDC_PROVEEDORES:
        if not isinstance(d.get(p), dict):
            d[p] = {}
    return d


def oidc_guardar(d):
    tmp = ARCHIVO_OIDC + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(d, f, ensure_ascii=False, indent=1)
    try:
        os.chmod(tmp, 0o600)
    except OSError:
        pass
    os.replace(tmp, ARCHIVO_OIDC)


def oidc_estado_publico():
    """Lo que se le puede decir al navegador: qué proveedores están listos.

    Nunca incluye el secreto. Si falta el Client ID el proveedor no está
    operativo, y la interfaz lo dice en lugar de enseñar un botón que falla.
    """
    d = oidc_leer()
    salida = {}
    for prov, meta in OIDC_PROVEEDORES.items():
        cfg = d.get(prov) or {}
        tiene_id = bool(str(cfg.get("client_id") or "").strip())
        activo = bool(cfg.get("activo"))
        if not activo:
            falta = "desactivado en Administración"
        elif not tiene_id:
            falta = "falta el Client ID"
        elif not str(cfg.get("client_secret") or "").strip() and prov != "apple":
            falta = "falta el Client Secret"
        else:
            falta = ""
        salida[prov] = {
            "nombre": meta["nombre"],
            "operativo": activo and tiene_id and not falta,
            "activo": activo,
            "falta": falta,
        }
    return salida


def _host_es_publico(host):
    """¿Es un nombre de dominio público y no de desarrollo?

    `localhost`, `127.0.0.1` y `::1` son este equipo; `skateds.duckdns.org` es
    Internet. La diferencia sirve para saber si una petición viene por el proxy
    del alojamiento o por el servidor de desarrollo, sin need adivinarlo por el
    puerto (que en producciónno se ve)."""
    h = (host or "").strip().lower()
    if not h or "." not in h:
        return False
    h = h.split(":", 1)[0]
    if h == "localhost" or h.startswith("127.") or h == "::1":
        return False
    return True


def _reenviado_proxy(headers):
    """(proto, host) real de la petición, o ("", "") si no se puede saber.

    De aquí sale la URI de retorno de los accesos externos (Google, Microsoft) y
    el mensaje del certificado, así que acertar aquí es lo que hace que Google
    acepte la vuelta. Orden, de más fiable a menos:

      1. `X-Forwarded-Proto` + `X-Forwarded-Host`: el proxy lo dice todo.
      2. `Forwarded` (RFC 7239): el proxy lo dice normalizado.
      3. La cabecera `Host`, que manda el NAVEGADOR y el proxy reenvía. Cuando
         entras por `https://skateds.duckdns.org`, el `Host` es el dominio
         público **aunque el proxy no añada nada más** —que es el caso de
         OuiHeberg, y por eso antes la URI de retorno caía a localhost—. El
         https se deduce de `X-Forwarded-Proto`, `X-Forwarded-Ssl: on` o
         `X-Forwarded-Port: 443`; si el proxy no dice nada, de que el host sea
         un dominio público (en desarrollo el `Host` es `localhost:8642` y esta
         regla no se aplica).

    En desarrollo (sin proxy) sigue saliendo `http://localhost:8642`, como
    siempre."""
    h = headers or {}
    # 1) Lo que dice el proxy de forma explícita.
    proto = str(h.get("X-Forwarded-Proto") or "").strip().lower()
    host = str(h.get("X-Forwarded-Host") or "").strip()
    # 2) La cabecera normalizada del RFC 7239, si la usa el proxy.
    if proto not in ("http", "https") or not host:
        for trozo in str(h.get("Forwarded") or "").split(","):
            for parte in trozo.split(";"):
                if "=" not in parte:
                    continue
                clave, valor = parte.split("=", 1)
                clave = clave.strip().lower()
                valor = valor.strip().strip('"')
                if clave == "proto" and proto not in ("http", "https"):
                    proto = valor.lower()
                elif clave == "host" and not host:
                    host = valor
    # 3) La cabecera `Host`, que manda el navegador y el proxy reenvía. Solo se
    #    usa si es un dominio público: así producción funciona aunque el proxy no
    #    añada nada (es el caso de OuiHeberg) y el desarrollo, cuyo `Host` es
    #    `localhost:8642`, sigue igual que siempre.
    if not host:
        host_h = str(h.get("Host") or "").strip()
        if _host_es_publico(host_h):
            host = host_h
    # 4) El protocolo, si todavía no se sabe.
    if proto not in ("http", "https"):
        if str(h.get("X-Forwarded-Ssl") or "").strip().lower() == "on":
            proto = "https"
        elif str(h.get("X-Forwarded-Port") or "").strip() == "443":
            proto = "https"
        elif _host_es_publico(host):
            proto = "https"
    if proto in ("http", "https") and host:
        return proto, host
    return "", ""


def url_publica(sesion_headers=None):
    """La URL pública de ESTA instalación.

    Antes salía siempre de `config.json` (`url_base`), que en producción
    seguía con el valor por defecto `http://localhost:8642/`: el proveedor
    recibía un `redirect_uri` de localhost y rechazaba el acceso, y encima
    Administración enseñaba esa misma dirección como si fuera la buena.

    Ahora el orden es:

      1. lo que diga `X-Forwarded-Proto` / `X-Forwarded-Host`, que escribe el
         proxy HTTPS de OuiHeberg: es la dirección REAL por la que entra la
         gente (comprobado: `https://skateds.duckdns.org`);
      2. `url_base` de la configuración, si el administrador la ha puesto;
      3. `http://localhost:8642/`, que es el valor de desarrollo de siempre.

    En producción (config sin tocar) gana el proxy → HTTPS y dominio
    correctos. En desarrollo no hay proxy → sale localhost, como antes.
    """
    proto, host = _reenviado_proxy(sesion_headers or {})
    if proto in ("http", "https") and host:
        return "%s://%s" % (proto, host.rstrip("/"))
    base = str(config_leer().get("url_base") or "").strip()
    if base.startswith(("http://", "https://")):
        return base.rstrip("/")
    return "http://localhost:8642"


def oidc_redirect_uri(prov, sesion_headers=None):
    return url_publica(sesion_headers) + "/api/oidc/%s/callback" % prov


def oidc_privado(prov, sesion_headers=None):
    """Configuración interna de un proveedor, o None si no está operativo."""
    cfg = oidc_leer().get(prov) or {}
    if not cfg.get("activo") or not str(cfg.get("client_id") or "").strip():
        return None
    meta = OIDC_PROVEEDORES[prov]
    return {
        "client_id": str(cfg["client_id"]).strip(),
        "client_secret": str(cfg.get("client_secret") or "").strip(),
        # La URI de retorno se Calcula con la URL pública real (ver
        # `url_publica`): es la que el proveedor tiene registrada.
        "redirect": oidc_redirect_uri(prov, sesion_headers),
        "iss": meta["iss"],
        "auth": meta["auth"],
        "token": meta["token"],
        "jwks": meta["jwks"],
        "scope": meta["scope"],
    }


# ---- Validación criptográfica del id_token (RS256, sin dependencias) ----


def oidc_jwk_a_clave_rsa(jwk):
    n = int.from_bytes(oidc_b64url_datos(jwk.get("n")), "big")
    e = int.from_bytes(oidc_b64url_datos(jwk.get("e")), "big")
    if n <= 0 or e <= 0:
        raise ValueError("JWK sin módulo o exponente")
    return n, e


def oidc_verificar_rs256(firma, mensaje, n, e):
    """Comprueba una firma RSASSA-PKCS1-v1_5 con SHA-256 (RFC 8017 §8.2.2).

    Se implementa con la biblioteca estándar a propósito (ver la nota de
    arriba). No descifra ni inventa nada: es la operación exacta que hace
    cualquier verificador de JWT.
    """
    k = (n.bit_length() + 7) // 8
    if len(firma) != k or k < 11:
        return False
    m = pow(int.from_bytes(firma, "big"), e, n)
    em = m.to_bytes(k, "big")
    digest = hashlib.sha256(mensaje).digest()
    # DigestInfo de SHA-256 (prefijo del estándar), no un hash suelto.
    t = bytes.fromhex("3031300d060960864801650304020105000420") + digest
    return em == b"\x00\x01" + b"\xff" * (len(em) - len(t) - 3) + b"\x00" + t


_JWKS_CACHE = {}


def oidc_jwks(url):
    """Claves públicas del proveedor, con caché en memoria.

    Si el proveedor no responde, se usa la última copia buena: quedarse sin
    claves dejaría fuera a todo el mundo, y son claves PÚBLICAS.
    """
    ahora = time.time()
    guardada = _JWKS_CACHE.get(url)
    if guardada and ahora - guardada[0] < 3600:
        return guardada[1]
    try:
        with urllib.request.urlopen(url, timeout=15, context=_SSL) as r:
            doc = json.loads(r.read().decode("utf-8"))
        claves = doc.get("keys") or []
        if claves:
            _JWKS_CACHE[url] = (ahora, claves)
            return claves
    except Exception:
        pass
    return guardada[1] if guardada else []


def oidc_iss_valido(iss, prov, cfg):
    """¿El emisor del id_token es de este proveedor?

    Microsoft es el caso especial: con el tipo de cuenta «common» (el que
    está configurado en Entra: cualquier inquilino + cuentas personales) el
    emisor NO es fijo. Una cuenta Hotmail/Outlook firma con el inquilino de
    consumidores (`9188040d-…`), y una cuenta de trabajo o escuela con el
    inquilino de su directorio. Comparar con un único emisor rechazaba a
    todas las que no fueran personales.

    Se aceptan, y solo esos:
      · el inquilino de consumidores (cuentas personales);
      · cualquier inquilino `https://login.microsoftonline.com/<GUID>/v2.0`
        (cuentas de trabajo o escuela, que es lo que permite «common»).

    Se sigue comprobando la FIRMA con las claves públicas del proveedor, así
    que un emisor inventado no pasa: sin la clave privada de Microsoft, el
    token no valida."""
    if not iss:
        return False
    if prov == "microsoft":
        m = re.match(r"^https://login\.microsoftonline\.com/([^/]+)/v2\.0$", str(iss))
        if not m:
            return False
        inquilino = m.group(1)
        # consumidores (personales) o cualquier inquilino válido (trabajo)
        return bool(
            inquilino == OIDC_MS_CONSUMERS_TID
            or re.match(r"^[0-9a-fA-F-]{36}$", inquilino)
        )
    return bool(str(iss) == str(cfg.get("iss") or ""))


def oidc_id_token_valido(token, prov, cfg, nonce_esperado):
    """Valida firma y claims del id_token. Devuelve (claims, error)."""
    partes = (token or "").split(".")
    if len(partes) != 3:
        return None, "id_token con formato inesperado"
    try:
        cabecera = json.loads(oidc_b64url_datos(partes[0]))
        claims = json.loads(oidc_b64url_datos(partes[1]))
        firma = oidc_b64url_datos(partes[2])
    except Exception:
        return None, "id_token ilegible"
    if not isinstance(claims, dict):
        return None, "id_token sin contenido"
    if cabecera.get("alg") != "RS256":
        return None, "algoritmo de firma no admitido (%s)" % cabecera.get("alg")
    mensaje = ("%s.%s" % (partes[0], partes[1])).encode("ascii")
    kid = cabecera.get("kid")
    claves = oidc_jwks(cfg["jwks"])
    if not claves:
        return None, "no se han podido obtener las claves del proveedor"
    firma_ok = False
    for jwk in claves:
        if jwk.get("kid") != kid or jwk.get("kty") != "RSA":
            continue
        try:
            n, e = oidc_jwk_a_clave_rsa(jwk)
        except Exception:
            continue
        if oidc_verificar_rs256(firma, mensaje, n, e):
            firma_ok = True
            break
    if not firma_ok:
        return None, "la firma del id_token no es válida"
    # Claims: emisor, audiencia, caducidad y nonce (anti-repetición).
    if not oidc_iss_valido(claims.get("iss"), prov, cfg):
        return None, "el emisor del id_token no es el esperado"
    aud = claims.get("aud")
    if isinstance(aud, list):
        if cfg["client_id"] not in aud:
            return None, "el id_token no va dirigido a esta aplicación"
    elif aud != cfg["client_id"]:
        return None, "el id_token no va dirigido a esta aplicación"
    try:
        exp = float(claims.get("exp") or 0)
    except (TypeError, ValueError):
        exp = 0
    if exp < time.time() - 120:  # 2 min de margen de reloj
        return None, "el id_token ha caducado"
    if nonce_esperado and claims.get("nonce") != nonce_esperado:
        return None, "el nonce no corresponde (respuesta repetida)"
    return claims, ""


# ---- Vinculación de la identidad externa con la cuenta interna ----


def oidc_cuenta_por_sub(lista, prov, sub):
    """Busca una cuenta interna por la identidad estable del proveedor.

    El `sub` es el identificador que da el proveedor y NO cambia: es con el
    que se reconoce a la persona aunque cambie su correo.
    """
    for u in lista:
        if u.get("oidc", {}).get(prov, {}).get("sub") == sub:
            return u
    return None


def oidc_metodos(u):
    """Métodos con los que se puede ENTRAR de verdad a una cuenta.

    Ojo: tener un correo NO es un método de acceso. Antes se añadía «correo»
    siempre que hubiera email, así que una cuenta a la que se le quitaba la
    contraseña y el proveedor seguía pareciendo que tenía un método válido: se
    la dejaba sin ninguna forma de entrar y el servidor no se daba cuenta.
    Aquí sólo cuenta lo que autentica.
    """
    m = []
    if u.get("hash"):
        m.append("usuario_clave")
    for prov in OIDC_PROVEEDORES:
        if (u.get("oidc", {}).get(prov, {}) or {}).get("sub"):
            m.append(prov)
    return m


def _revocar_sesiones_de(usuario_id):
    """Cierra las sesiones vivas de una cuenta y dice cuántas.

    Se usa cuando el administrador cambia el rol o bloquea una cuenta, y
    también al cambiar la contraseña: sin esto, quien tuviera la sesión
    abierta seguiría dentro con las credenciales antiguas.
    """
    with _SESION_LOCK:
        afectadas = [
            t for t, s in SESIONES.items() if s.get("usuario_id") == usuario_id
        ]
        for t in afectadas:
            SESIONES.pop(t, None)
    if afectadas:
        _guardar_sesiones()
    return len(afectadas)


# ---------------- Restablecer la contraseña ----------------
#
# Mismo criterio que el acceso Free: un CÓDIGO que llega por correo y se
# teclea. Nada de enlaces que entren solos. El código se guarda hasheado
# (PBKDF2 con el id de cuenta como sal), caduca, es de un solo uso y cuenta
# los intentos.
#
# La respuesta a «envíame un código» es la misma exista o no el correo: si
# fuera distinta, esta pantalla serviría para saber qué direcciones están
# registradas.

RECUPERACION_MINUTOS = 30
RECUPERACION_INTENTOS = 5
RECUPERACION_ENVIOS_HORA = 5
RECUPERACION_REENVIO_SEG = 60


def _recuperacion_leer():
    try:
        with open(ARCHIVO_RECUPERACION, "r", encoding="utf-8") as f:
            d = json.load(f)
    except (OSError, ValueError):
        d = {}
    if not isinstance(d, dict):
        d = {}
    if not isinstance(d.get("cuentas"), dict):
        d["cuentas"] = {}
    return d


_RECUPERACION_LOCK = threading.Lock()


def _purgar_caducados(cuentas):
    """Quita SÓLO los registros cuyo código ya caducó y cuya información de
    envíos ya no sirve. Devuelve (registros_que_quedan, cuántos_se_fueron).

    Reglas, deliberadamente conservadoras:

    - Un código caducado se elimina cuando sus envíos de la última hora
      también han caducado. Si se fuera antes, se perdería el histórico de
      envíos y el LÍMITE POR HORA se reiniciaría, que es justo lo que no debe
      pasar.
    - Un registro malformado, o sin fecha de caducidad que se pueda leer, SE
      CONSERVA. No se sabe cuándo caduca y borrarlo sería destruir datos.
    - Los contadores de intentos no se tocan: se va el registro entero o no se
      toca. Las cuentas, las contraseñas y las sesiones no entran aquí.
    """
    ahora = time.time()
    quedan = {}
    fuera = 0
    for clave, reg in (cuentas or {}).items():
        if not isinstance(reg, dict):
            quedan[clave] = reg
            continue
        expira = reg.get("expira")
        if not isinstance(expira, (int, float)) or expira <= 0:
            quedan[clave] = reg  # sin caducidad legible: se conserva
            continue
        envios_recientes = any(
            isinstance(t, (int, float)) and ahora - t < 3600
            for t in (reg.get("envios") or [])
        )
        if expira < ahora and not envios_recientes:
            fuera += 1
            continue
        quedan[clave] = reg
    return quedan, fuera


def _recuperacion_guardar(d):
    # La purga va AQUÍ, en el guardado: así no hace falta un ciclo extra de
    # leer-modificar-escribir, que es donde se pierden registros cuando dos
    # peticiones se pisan. Con cerrojo, para no dejar la escritura a medias.
    with _RECUPERACION_LOCK:
        d["cuentas"], _ = _purgar_caducados(d.get("cuentas") or {})
        tmp = ARCHIVO_RECUPERACION + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(d, f, ensure_ascii=False, indent=1)
        try:
            os.chmod(tmp, 0o600)
        except OSError:
            pass
        os.replace(tmp, ARCHIVO_RECUPERACION)


def _recuperacion_hash(usuario_id, codigo):
    sal = ("mds-recuperacion:" + str(usuario_id or "")).encode("utf-8")
    return hashlib.pbkdf2_hmac(
        "sha256", str(codigo or "").encode("utf-8"), sal, 120000
    ).hex()


def _recuperacion_emitir(d, u):
    """Genera el código y guarda sólo su hash. Uno vigente por cuenta."""
    codigo = _free_codigo_nuevo(int(config_leer().get("free_codigo_largo", 6) or 6))
    ahora = time.time()
    reg = d["cuentas"].get(u.get("id")) or {}
    envios = [t for t in (reg.get("envios") or []) if ahora - t < 3600]
    envios.append(ahora)
    d["cuentas"][u["id"]] = {
        "hash": _recuperacion_hash(u.get("id"), codigo),
        "expira": ahora + RECUPERACION_MINUTOS * 60,
        "intentos": 0,
        "emitido": ahora,
        "envios": envios,
    }
    return codigo


def _recuperacion_limite(d, u):
    """(True, mensaje) si no se puede enviar otro código todavía."""
    reg = d["cuentas"].get(u.get("id")) or {}
    ahora = time.time()
    envios = [t for t in (reg.get("envios") or []) if ahora - t < 3600]
    if envios and ahora - max(envios) < RECUPERACION_REENVIO_SEG:
        return True, (
            "ya se ha enviado un código hace poco; espera un "
            "momento antes de pedir otro"
        )
    if len(envios) >= RECUPERACION_ENVIOS_HORA:
        return True, (
            "demasiados códigos para este correo en la última hora; inténtalo más tarde"
        )
    return False, ""


def acceso_recuperar(email, cabeceras=None):
    """Pide un código para restablecer la contraseña.

    Devuelve siempre lo mismo (ok, estado «enviado») exista o no el correo:
    la respuesta honesta sobre el envío va en «detalle», que es lo que se ve
    cuando no hay SMTP.

    La cuenta se busca en los DOS registros. Antes solo se miraba en
    `usuarios.json`, así que una cuenta creada por correo —que entra con un
    código y no tiene contraseña— recibía la respuesta «enviado» sin que se
    enviase nada: quien pedía el código se quedaba sin correo y sin ninguna
    explicación. Ahora esas cuentas también reciben el código, y con él ponen
    su contraseña (misma comprobación de siempre: poseer el correo).
    """
    email = str(email or "").strip().lower()
    d = _recuperacion_leer()
    u = next(
        (
            x
            for x in usuarios_leer()
            if str(x.get("email") or "").strip().lower() == email
        ),
        None,
    )
    origen = "usuarios"
    if not u:
        u = _free_por_email(email)
        origen = "prueba_correo"
    if not u:
        # Mismo tiempo y misma forma de respuesta que con una cuenta real,
        # para que el «silencioso» no sea además el rápido.
        return {
            "ok": True,
            "enviado": False,
            "estado": "enviado",
            "detalle": _msg("rec_si_correo", cabeceras),
        }
    limitado, msg = _recuperacion_limite(d, u)
    if limitado:
        return {"ok": False, "error": msg, "estado": "limite"}
    codigo = _recuperacion_emitir(d, u)
    _recuperacion_guardar(d)
    if origen == "prueba_correo" and not u.get("hash"):
        texto = (
            "Has pedido una contraseña para tu cuenta de SkateDS.\n\n"
            "Tu código es:\n\n    " + codigo + "\n\n"
            "Escríbelo en la pantalla donde lo está pidiendo, junto con "
            "la contraseña nueva que quieras usar.\n"
            "Caduca en %d minutos y sólo se puede usar una vez.\n"
            "Después entrarás con tu correo y esa contraseña.\n" % RECUPERACION_MINUTOS
        )
    else:
        texto = (
            "Has pedido cambiar la contraseña de SkateDS.\n\n"
            "Tu código es:\n\n    " + codigo + "\n\n"
            "Escríbelo en la pantalla donde lo está pidiendo.\n"
            "Caduca en %d minutos y sólo se puede usar una vez.\n"
            % RECUPERACION_MINUTOS
        )
    ok_mail, detalle = correo_enviar(
        email, "Código para cambiar tu contraseña de SkateDS", texto
    )
    return {
        "ok": True,
        "enviado": ok_mail,
        "estado": "enviado",
        "detalle": detalle if not ok_mail else "",
        "origen": origen,
        "tiene_clave": bool(u.get("hash")),
    }


def acceso_restablecer(email, codigo, clave, cabeceras=None):
    """Cambia la contraseña con un código válido. Cierra las sesiones vivas.

    Sirve para las dos clases de cuenta: las de usuario y contraseña
    (`usuarios.json`) y las creadas por correo (`free_prueba.json`). En las
    segundas no había contraseña que cambiar, así que lo que se hace es
    PONERLA: la cuenta gana su acceso local y entra con su correo. No se crea
    una segunda cuenta con el mismo correo (una cuenta, una persona: es lo que
    dice `docs/AUTENTICACION.md`).
    """
    email = str(email or "").strip().lower()
    codigo = re.sub(r"\D", "", str(codigo or ""))
    clave = str(clave or "")
    if len(clave) < 8:
        return {"ok": False, "error": _msg("rec_clave_corta", cabeceras)}
    d = _recuperacion_leer()
    u = next(
        (
            x
            for x in usuarios_leer()
            if str(x.get("email") or "").strip().lower() == email
        ),
        None,
    )
    origen = "usuarios"
    if not u:
        u = _free_por_email(email)
        origen = "prueba_correo"
    # Un solo mensaje para todos los caminos que fallan.
    if not u or not codigo:
        return {"ok": False, "error": _msg("free_codigo_mal", cabeceras)}
    reg = d["cuentas"].get(u.get("id"))
    if not reg:
        return {"ok": False, "error": _msg("free_codigo_mal", cabeceras)}
    if float(reg.get("expira") or 0) < time.time():
        d["cuentas"].pop(u.get("id"), None)
        _recuperacion_guardar(d)
        return {"ok": False, "error": _msg("rec_codigo_caducado", cabeceras)}
    if int(reg.get("intentos") or 0) >= RECUPERACION_INTENTOS:
        return {"ok": False, "error": _msg("rec_demasiados", cabeceras)}
    if not hmac.compare_digest(
        reg.get("hash", ""), _recuperacion_hash(u.get("id"), codigo)
    ):
        reg["intentos"] = int(reg.get("intentos") or 0) + 1
        _recuperacion_guardar(d)
        return {"ok": False, "error": _msg("free_codigo_mal", cabeceras)}
    # Código correcto. Una cuenta bloqueada no cambia su contraseña: el código
    # NO se gasta, por si la administración la desbloquea antes de que caduque.
    if u.get("estado") == "bloqueado":
        return {"ok": False, "error": _msg("login_bloqueada", cabeceras)}
    # Correcto: se gasta el código y se cambia la contraseña.
    d["cuentas"].pop(u.get("id"), None)
    _recuperacion_guardar(d)
    sal = secrets.token_hex(16)
    if origen == "usuarios":
        lista = usuarios_leer()
        encontrado = next((x for x in lista if x.get("id") == u.get("id")), None)
        if not encontrado:
            return {"ok": False, "error": _msg("cuenta_no_encontrada", cabeceras)}
        encontrado["sal"], encontrado["hash"] = sal, hash_clave(clave, sal)
        usuarios_guardar(lista)
        revocadas = _revocar_sesiones_de(u.get("id"))
        return {
            "ok": True,
            "usuario": encontrado.get("usuario"),
            "sesiones_cerradas": revocadas,
        }
    # Cuenta creada por correo: gana su contraseña. El nombre con el que se
    # entra es el propio correo, y la sesión lleva el rol de la cuenta.
    df = _free_leer()
    cuenta = (df.get("usuarios") or {}).get(u.get("id"))
    if not cuenta:
        return {"ok": False, "error": _msg("cuenta_no_encontrada", cabeceras)}
    cuenta["sal"], cuenta["hash"] = sal, hash_clave(clave, sal)
    cuenta["clave_desde"] = round(time.time(), 3)
    _free_evento(cuenta, "clave", "contraseña puesta desde la recuperación")
    _free_guardar(df)
    revocadas = _revocar_sesiones_de(cuenta.get("id"))
    return {
        "ok": True,
        "usuario": _free_email_normal(cuenta.get("email")),
        "origen": "prueba_correo",
        "sesiones_cerradas": revocadas,
    }


# ---------------- páginas de acceso ----------------

# Textos de la pantalla de acceso en los cuatro idiomas de la app.
# Se aplican al HTML ya montado: la pantalla se pinta en español y
# cada frase se cambia por la del idioma de quien entra (la cookie
# mds_idioma o, si no viene, Accept-Language). Mismo criterio que
# MSG_API: frases completas y con su ancla, para que un reemplazo no
# se coma un identificador del JavaScript.
LOGIN_TXT = {
    "Escribe el código que te ha llegado por correo.": {
        "ca": "Escriu el codi que t'ha arribat per correu.",
        "eu": "Idatzi postaz heldu zaizun kodea.",
        "gl": "Escribe o código que che chegou por correo.",
    },
    "Comprobando el código…": {
        "ca": "Comprovant el codi…",
        "eu": "Kodea egiaztatzen…",
        "gl": "Comprobando o código…",
    },
    "Escribe el correo de tu cuenta.": {
        "ca": "Escriu el correu del teu compte.",
        "eu": "Idatzi zure kontuaren posta.",
        "gl": "Escribe o correo da túa conta.",
    },
    "No se pudo cambiar la contraseña.": {
        "ca": "No s'ha pogut canviar la contrasenya.",
        "eu": "Ezin izan da pasahitza aldatu.",
        "gl": "Non se puido cambiar o contrasinal.",
    },
    "Contraseña cambiada. Ya puedes entrar con «": {
        "ca": "Contrasenya canviada. Ja pots entrar amb «",
        "eu": "Pasahitza aldatu da. Sar zaitezke «",
        "gl": "Contrasinal cambiado. Xa podes entrar con «",
    },
    '"con «Enviarme un código»: el que envía el administrador "': {
        "ca": '"amb «Enviar-me un codi»: el que envia l\'administrador "',
        "eu": '"«Bidali kode bat» botoarekin: administratzaileak bidaltzen duena "',
        "gl": '"con «Enviarme un código»: envíao o administrador "',
    },
    '"para entrar es otro y no vale para cambiar la contraseña.");': {
        "ca": '"per entrar és un altre i no serveix per canviar la contrasenya.");',
        "eu": '"sartzekoa bestelakoa da eta ez du balio pasahitza aldatzeko.");',
        "gl": '"para entrar é outro e non vale para cambiar o contrasinal.");',
    },
    '" Pulsa «Enviarme un código» para recibir "': {
        "ca": '" Prem «Enviar-me un codi» per rebre\'n "',
        "eu": '" Sakatu «Bidali kode bat» berri bat jasotzeko "',
        "gl": '" Preme «Enviarme un código» para recibir "',
    },
    '"uno nuevo.");': {
        "ca": '"un de nou.");',
        "eu": '"bat.");',
        "gl": '"un novo.");',
    },
    '" El código de esta pantalla se pide aquí, "': {
        "ca": '" El codi d\'aquesta pantalla es demana aquí, "',
        "eu": '" Pantaila honen kodea hemen eskatzen da, "',
        "gl": '" O código desta pantalla pídese aquí, "',
    },
    "Crear usuario": {
        "ca": "Crear usuari",
        "eu": "Erabiltzailea sortu",
        "gl": "Crear usuario",
    },
    "<title>Entrar — SkateDS</title>": {
        "ca": "<title>Entrar — SkateDS</title>",
        "eu": "<title>Sartu — SkateDS</title>",
        "gl": "<title>Entrar — SkateDS</title>",
    },
    ">Entrar</button>": {
        "ca": ">Entrar</button>",
        "eu": ">Sartu</button>",
        "gl": ">Entrar</button>",
    },
    "Crea el usuario y la contraseña de SkateDS.": {
        "ca": "Crea l'usuari i la contrasenya de SkateDS.",
        "eu": "Sortu SkateDS-eko erabiltzailea eta pasahitza.",
        "gl": "Crea o usuario e o contrasinal de SkateDS.",
    },
    "Usuario y contraseña de SkateDS.": {
        "ca": "Usuari i contrasenya de SkateDS.",
        "eu": "SkateDS-eko erabiltzailea eta pasahitza.",
        "gl": "Usuario e contrasinal de SkateDS.",
    },
    ">Usuario<": {
        "ca": ">Usuari<",
        "eu": ">Erabiltzailea<",
        "gl": ">Usuario<",
    },
    ">Clave<": {
        "ca": ">Clau<",
        "eu": ">Giltza<",
        "gl": ">Clave<",
    },
    "Repite la contraseña": {
        "ca": "Repeteix la contrasenya",
        "eu": "Errepikatu pasahitza",
        "gl": "Repite o contrasinal",
    },
    "Mostrar contraseña": {
        "ca": "Mostrar la contrasenya",
        "eu": "Erakutsi pasahitza",
        "gl": "Mostrar contrasinal",
    },
    "Recordar sesión (30 días)": {
        "ca": "Recordar la sessió (30 dies)",
        "eu": "Saioa gogoratu (30 egun)",
        "gl": "Recordar sesión (30 días)",
    },
    "&#191;Has olvidado tu": {
        "ca": "&#191;Has oblidat la",
        "eu": "Pasahitza ahaztu ala",
        "gl": "Esqueciches o",
    },
    "contrase&#241;a?<": {
        "ca": "contrasenya?<",
        "eu": "duzu?<",
        "gl": "contrasinal?<",
    },
    ">created by ": {
        "ca": ">creat per ",
        "eu": ">sortzailea ",
        "gl": ">creado por ",
    },
    ">Prueba gratuita<": {
        "ca": ">Prova gratuïta<",
        "eu": ">Proba doakoa<",
        "gl": ">Proba gratuíta<",
    },
    "Escribe tu correo y te enviamos un código de un solo uso.": {
        "ca": "Escriu el teu correu i t'enviem un codi d'un sol ús.",
        "eu": "Idatzi zure posta eta behin betiko kode bat bidaliko dizugu.",
        "gl": "Escribe o teu correo e enviamosche un código dun só uso.",
    },
    "Con él entras durante 7 días, sin tarjeta.": {
        "ca": "Amb ell entres durant 7 dies, sense targeta.",
        "eu": "Harekin 7 egun sartu ahal izango zara, txartelik gabe.",
        "gl": "Con el entras durante 7 días, sen tarxeta.",
    },
    "Correo electrónico": {
        "ca": "Correu electrònic",
        "eu": "Posta elektronikoa",
        "gl": "Correo electrónico",
    },
    'placeholder="tu@correo.es"': {
        "ca": 'placeholder="el-teu@correu.cat"',
        "eu": 'placeholder="zurea@posta.eus"',
        "gl": 'placeholder="ounon@correo.gal"',
    },
    " cifras del correo": {
        "ca": " xifres del correu",
        "eu": " postako zifrak",
        "gl": " cifras do correo",
    },
    ">Solicitar código<": {
        "ca": ">Sol·licitar codi<",
        "eu": ">Kodea eskatu<",
        "gl": ">Solicitar código<",
    },
    "Código recibido": {
        "ca": "Codi rebut",
        "eu": "Jasotako kodea",
        "gl": "Código recibido",
    },
    ">Verificar y entrar<": {
        "ca": ">Verificar i entrar<",
        "eu": ">Egiaztatu eta sartu<",
        "gl": ">Verificar e entrar<",
    },
    ">Reenviar código<": {
        "ca": ">Reenviar codi<",
        "eu": ">Kodea berbidali<",
        "gl": ">Reenviar código<",
    },
    "Activar clave Pro": {
        "ca": "Activar clau Pro",
        "eu": "Pro giltza aktibatu",
        "gl": "Activar clave Pro",
    },
    "Clave Pro": {
        "ca": "Clau Pro",
        "eu": "Pro giltza",
        "gl": "Clave Pro",
    },
    'placeholder="Clave de 12 caracteres"': {
        "ca": 'placeholder="Clau de 12 caràcters"',
        "eu": 'placeholder="12 karaktereko giltza"',
        "gl": 'placeholder="Clave de 12 caracteres"',
    },
    "Te enviamos un código a tu correo y lo escribes aquí, con la": {
        "ca": "T'enviem un codi al teu correu i l'escrius aquí, amb la",
        "eu": "Zure postara kode bat bidaliko dugu eta hemen idatziko duzu,",
        "gl": "Enviamosche un código ao teu correo e escríbeo aquí, co",
    },
    "contraseña nueva. El código caduca y sólo se usa una vez.": {
        "ca": "contrasenya nova. El codi caduca i només s'usa una vegada.",
        "eu": "pasahitz berriarekin. Kodeak iraungi da eta behin bakarrik erabiltzen da.",
        "gl": "contrasinal novo. O código caduca e só se usa unha vez.",
    },
    "Si tu cuenta se creó con tu correo (la prueba gratuita)": {
        "ca": "Si el teu compte es va crear amb el teu correu (la prova gratuïta)",
        "eu": "Zure kontua zure postarekin sortu bada (proba doakoa)",
        "gl": "Se a túa conta se creou co teu correo (a proba gratuíta)",
    },
    "y no tiene contraseña, aquí puedes ponerla: después entrarás con ese": {
        "ca": "i no té contrasenya, aquí la pots posar: després entraràs amb aquest",
        "eu": "eta pasahitzik ez badu, heman jarri dezakezu: gero",
        "gl": "e non ten contrasinal, aquí podes poñelo: despois entrarás con ese",
    },
    "mismo correo y esa contraseña.": {
        "ca": "mateix correu i aquesta contrasenya.",
        "eu": "posta eta pasahitz horrekin sartuko zara.",
        "gl": "mesmo correo e ese contrasinal.",
    },
    "Correo de la cuenta": {
        "ca": "Correu del compte",
        "eu": "Kontuaren posta",
        "gl": "Correo da conta",
    },
    ">Enviarme un código<": {
        "ca": ">Enviar-me un codi<",
        "eu": ">Bidali kode bat<",
        "gl": ">Enviarme un código<",
    },
    "Código del correo": {
        "ca": "Codi del correu",
        "eu": "Postako kodea",
        "gl": "Código do correo",
    },
    "Contraseña nueva (8 caracteres o más)": {
        "ca": "Contrasenya nova (8 caràcters o més)",
        "eu": "Pasahitz berria (8 karaktere edo gehiago)",
        "gl": "Contrasinal novo (8 caracteres ou máis)",
    },
    ">Cambiar la contraseña<": {
        "ca": ">Canviar la contrasenya<",
        "eu": ">Pasahitza aldatu<",
        "gl": ">Cambiar o contrasinal<",
    },
    ">Volver a la entrada<": {
        "ca": ">Tornar a l'entrada<",
        "eu": ">Sarrerara itzuli<",
        "gl": ">Volver á entrada<",
    },
    "O entra con": {
        "ca": "O entra amb",
        "eu": "Sartu honekin",
        "gl": "Ou entra con",
    },
    "Entrar con ": {
        "ca": "Entrar amb ",
        "eu": "Sartu honekin: ",
        "gl": "Entrar con ",
    },
    "Acceso con ": {
        "ca": "Accés amb ",
        "eu": "Sarbidea honekin: ",
        "gl": "Acceso con ",
    },
    " completado.": {
        "ca": " completat.",
        "eu": " burututa.",
        "gl": " completado.",
    },
    "No se pudo entrar.": {
        "ca": "No s'ha pogut entrar.",
        "eu": "Ezin izan da sartu.",
        "gl": "Non se puido entrar.",
    },
    "Error de red.": {
        "ca": "Error de xarxa.",
        "eu": "Sare-errorea.",
        "gl": "Erro de rede.",
    },
    "Rellena usuario y clave.": {
        "ca": "Omple l'usuari i la clau.",
        "eu": "Bete erabiltzailea eta pasahitza.",
        "gl": "Rechea usuario e clave.",
    },
    "Las claves no coinciden.": {
        "ca": "Les claus no coincideixen.",
        "eu": "Pasahitzak ez datoz bat.",
        "gl": "As claves non coinciden.",
    },
    "Escribe tu correo.": {
        "ca": "Escriu el teu correu.",
        "eu": "Idatzi zure posta.",
        "gl": "Escribe o teu correo.",
    },
    "Enviando el código…": {
        "ca": "Enviant el codi…",
        "eu": "Kodea bidaltzen…",
        "gl": "Enviando o código…",
    },
    "No se pudo iniciar la prueba.": {
        "ca": "No s'ha pogut iniciar la prova.",
        "eu": "Ezin izan da proba hasi.",
        "gl": "Non se puido iniciar a proba.",
    },
    "Te hemos enviado un correo con un código de ": {
        "ca": "T'hem enviat un correu amb un codi de ",
        "eu": "Kode bat duen mezu bat bidali dizugu, ",
        "gl": "Enviamosche un correo cun código de ",
    },
    " cifras. Escríbelo aquí y pulsa ": {
        "ca": " xifres. Escriu-lo aquí i prem ",
        "eu": " zifrak. Idatzi hemen eta sakatu ",
        "gl": " cifras. Escríbeo aquí e preme ",
    },
    "«Verificar el código y entrar».": {
        "ca": "«Verificar el codi i entrar».",
        "eu": "«Egiaztatu kodea eta sartu».",
        "gl": "«Verificar o código e entrar».",
    },
    "Solicitud registrada, pero no se pudo enviar el correo: ": {
        "ca": "Sol·licitud registrada, però no s'ha pogut enviar el correu: ",
        "eu": "Eskaera erregistratu da, baina ezin izan da posta bidali: ",
        "gl": "Solicitude rexistrada, pero non se puido enviar o correo: ",
    },
    "configura el correo del administrador": {
        "ca": "configura el correu de l'administrador",
        "eu": "konfiguratu administratzailearen posta",
        "gl": "configura o correo do administrador",
    },
    "Código no válido.": {
        "ca": "Codi no vàlid.",
        "eu": "Kode baliogabea.",
        "gl": "Código non válido.",
    },
    " Pulsa «Enviar otro código» para recibir uno nuevo.": {
        "ca": " Prem «Enviar un altre codi» per rebre'n un de nou.",
        "eu": " Sakatu «Beste kode bat bidali» berri bat jasotzeko.",
        "gl": " Preme «Enviar outro código» para recibir un novo.",
    },
    "Escribe la clave Pro.": {
        "ca": "Escriu la clau Pro.",
        "eu": "Idatzi Pro giltza.",
        "gl": "Escribe a clave Pro.",
    },
    "Comprobando la clave…": {
        "ca": "Comprovant la clau…",
        "eu": "Giltza egiaztatzen…",
        "gl": "Comprobando a clave…",
    },
    "Clave Pro activada. Ya puedes entrar con tu usuario.": {
        "ca": "Clau Pro activada. Ja pots entrar amb el teu usuari.",
        "eu": "Pro giltza aktibatu da. Zure erabiltzailearekin sar zaitezke.",
        "gl": "Clave Pro activada. Xa podes entrar co teu usuario.",
    },
    "No se pudo activar la clave.": {
        "ca": "No s'ha pogut activar la clau.",
        "eu": "Ezin izan da giltza aktibatu.",
        "gl": "Non se puido activar a clave.",
    },
    "No se pudo enviar el código.": {
        "ca": "No s'ha pogut enviar el codi.",
        "eu": "Ezin izan da kodea bidali.",
        "gl": "Non se puido enviar o código.",
    },
    "Te hemos enviado un código. Escríbelo abajo con la ": {
        "ca": "T'hem enviat un codi. Escriu-lo a baix amb la ",
        "eu": "Kode bat bidali dizugu. Idatzi behean ",
        "gl": "Enviamosche un código. Escríbeo abaixo coa ",
    },
    "contraseña nueva y pulsa «Cambiar la contraseña».": {
        "ca": "contrasenya nova i prem «Canviar la contrasenya».",
        "eu": "pasahitz berriarekin eta sakatu «Pasahitza aldatu».",
        "gl": "contrasinal novo e preme «Cambiar o contrasinal».",
    },
    "No se pudo enviar el correo.": {
        "ca": "No s'ha pogut enviar el correu.",
        "eu": "Ezin izan da posta bidali.",
        "gl": "Non se puido enviar o correo.",
    },
    "Escribe el correo y el código que te ha llegado.": {
        "ca": "Escriu el correu i el codi que t'ha arribat.",
        "eu": "Idatzi posta eta heldu zaizun kodea.",
        "gl": "Escribe o correo e o código que che chegou.",
    },
    "La contraseña necesita 8 caracteres o más.": {
        "ca": "La contrasenya necessita 8 caràcters o més.",
        "eu": "Pasahitzak 8 karaktere edo gehiago behar ditu.",
        "gl": "O contrasinal necesita 8 caracteres ou máis.",
    },
    "Cambiando la contraseña…": {
        "ca": "Canviant la contrasenya…",
        "eu": "Pasahitza aldatzen…",
        "gl": "Cambiando o contrasinal…",
    },
    "No se pudo completar el acceso: ": {
        "ca": "No s'ha pogut completar l'accés: ",
        "eu": "Ezin izan da sarbidea osatu: ",
        "gl": "Non se puido completar o acceso: ",
    },
}


def _html_login(crear=False, idioma="es"):
    titulo = "Crear usuario" if crear else "Entrar"
    accion = "crear_acceso" if crear else "login"
    texto = (
        "Crea el usuario y la contraseña de SkateDS."
        if crear
        else "Usuario y contraseña de SkateDS."
    )
    campo_clave2 = (
        '<label>Repite la contraseña<input type="password" id="clave2" '
        'autocomplete="new-password"></label>'
        if crear
        else ""
    )
    # «Mostrar contraseña» sirve en las dos pantallas; «recordar sesión»
    # solo al entrar, porque al crear usuario aún no hay sesión que guardar.
    casillas = (
        '<label class="opcion"><input type="checkbox" id="ver_clave">'
        "Mostrar contraseña</label>"
    )
    if not crear:
        casillas += (
            '<label class="opcion">'
            '<input type="checkbox" id="recordar" checked>'
            "Recordar sesión (30 días)</label>"
        )
    _html = """<!doctype html>
<html lang="es"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>%s — SkateDS</title>
<link rel="icon" type="image/png" href="img/icono-64.png?v=ICONV">
<link rel="shortcut icon" type="image/png" href="img/icono-64.png?v=ICONV">
<link rel="apple-touch-icon" href="img/icono-128.png?v=ICONV">
<link rel="manifest" href="manifest.webmanifest?v=ICONV">
<meta name="theme-color" content="#7c3aed">
<style>
/* ===================================================================
   PANTALLA DE ENTRADA — misma identidad que la aplicación
   -------------------------------------------------------------------
   Colores, degradado y forma salen de los tokens de css/estilo.css
   (--fondo/--panel/--acento/--acento-osc/--borde/--texto), así que la
   entrada y la app se leen como el mismo programa. Themas día y noche
   con html[data-tema]; el JS de más abajo pone el que toque antes de
   pintar, para que no haya fogonazo.
   =================================================================== */
*, *::before, *::after { box-sizing: border-box; }
:root {
  --sk-fondo: #0e0b1a;  --sk-panel: #171230;  --sk-panel2: #1f1942;
  --sk-borde: #332a5c;  --sk-texto: #f4f1fb;  --sk-suave: #a99cd8;
  --sk-acento: #7c4dff; --sk-acento-osc: #9333ea; --sk-radio: 12px;
}
html[data-tema="dia"] {
  --sk-fondo: #f7f4fd;  --sk-panel: #ffffff;  --sk-panel2: #efeaf9;
  --sk-borde: #ddd3f0;  --sk-texto: #1e1b33;  --sk-suave: #5c5478;
  --sk-acento: #7c3aed; --sk-acento-osc: #a21caf;
}
html { color-scheme: light dark; }
body {
  margin: 0; min-height: 100vh; min-height: 100dvh;
  font-family: system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
  font-size: 14px; line-height: 1.5; color: var(--sk-texto);
  background: var(--sk-fondo);
  background-image:
    radial-gradient(1100px 520px at 12%% -8%%, rgba(124,77,255,.20), transparent 62%%),
    radial-gradient(900px 480px at 96%% 108%%, rgba(34,211,238,.14), transparent 60%%);
  display: flex; align-items: center; justify-content: center;
  padding: 28px 20px;
}
/* Marco: tarjeta ancha, dos zonas en escritorio */
.tarjeta {
  width: 100%%; max-width: 1020px;
  background: var(--sk-panel);
  border: 1px solid var(--sk-borde);
  border-radius: 22px;
  box-shadow: 0 24px 70px rgba(20,10,50,.28);
  overflow: hidden;
  display: grid;
  grid-template-columns: 1.05fr .95fr;
  align-items: stretch;
}
/* ---- zona izquierda: identidad + acceso ---- */
.zona {
  padding: 34px 34px 30px;
  display: flex; flex-direction: column; gap: 16px;
  min-width: 0;
}
.zona + .zona {
  border-left: 1px solid var(--sk-borde);
  background: var(--sk-panel2);
  background-image: linear-gradient(180deg, rgba(124,77,255,.10), rgba(34,211,238,.05));
}
.marca {
  display: flex; align-items: center; gap: 12px;
  margin: 0; font-size: 24px; font-weight: 800; letter-spacing: -.02em;
  color: var(--sk-texto);
}
.marca img {
  width: 44px; height: 44px; border-radius: 11px; flex: 0 0 auto;
  box-shadow: 0 0 0 1px rgba(124,77,255,.26), 0 6px 16px rgba(124,77,255,.24);
}
.marca .brillo {
  background: linear-gradient(115deg, var(--sk-acento), #22d3ee);
  -webkit-background-clip: text; background-clip: text;
  -webkit-text-fill-color: transparent;
}
.sub { margin: 0; color: var(--sk-suave); font-size: 13.5px; }
.entrada { display: flex; flex-direction: column; gap: 14px; }
label { display: block; font-size: 13px; color: var(--sk-suave); }
input[type="text"], input[type="password"], input[type="email"] {
  display: block; width: 100%%; margin-top: 6px;
  padding: 11px 13px; font: inherit; font-size: 14px;
  color: var(--sk-texto); background: var(--sk-fondo);
  border: 1px solid var(--sk-borde); border-radius: var(--sk-radio);
  transition: border-color .15s ease, box-shadow .15s ease;
}
input::placeholder { color: var(--sk-suave); opacity: .75; }
input:focus {
  outline: none; border-color: var(--sk-acento);
  box-shadow: 0 0 0 3px rgba(124,77,255,.28);
}
/* Casillas y botones, con la misma forma que la app */
.opcion { display: inline-flex; align-items: center; gap: 8px;
          color: var(--sk-suave); font-size: 12.5px; cursor: pointer; }
.opcion input { width: 16px; height: 16px; margin: 0; flex: 0 0 auto;
                accent-color: var(--sk-acento); cursor: pointer; }
button, .boton {
  font: inherit; font-size: 14px; font-weight: 600; cursor: pointer;
  padding: 11px 18px; border-radius: var(--sk-radio);
  border: 1px solid var(--sk-acento-osc); color: #fff;
  background: linear-gradient(135deg, var(--sk-acento) 0%%, var(--sk-acento-osc) 100%%);
  transition: filter .15s ease;
}
/* ---- accesos externos (Google / Microsoft / Apple) ----
   Estilo propio, NO el degradado de la marca: fondo claro, letra oscura y el
   logotipo oficial al lado del texto. Es el patrón que usan GitHub y el resto
   de servicios en su pantalla de acceso, y es lo que hace que el texto se lea.
   El botón heredaba `class="boton"` (degradado + letra blanca) y no se leía. */
.boton-externo, a.boton-externo {
  display: inline-flex; align-items: center; justify-content: center;
  gap: 9px; min-height: 42px; padding: 10px 18px;
  font-size: 14px; font-weight: 600; line-height: 1.2;
  color: #1f2328 !important; background: #ffffff;
  border: 1px solid #d1d9e0; border-radius: 8px;
  text-decoration: none; cursor: pointer;
  box-shadow: 0 1px 2px rgba(31,35,40,.07);
  transition: background var(--mov-rapido, .12s) var(--mov-curva, ease),
              border-color var(--mov-rapido, .12s) var(--mov-curva, ease);
}
.boton-externo:hover, a.boton-externo:hover { background: #f3f4f6; border-color: #c1c9d0; }
.boton-externo:active, a.boton-externo:active { background: #ebeef1; }
.boton-externo:focus-visible { outline: none; box-shadow: var(--foco, none); }
.boton-externo svg { flex: 0 0 auto; display: block; }
.boton-externo span { white-space: nowrap; }
button:hover, .boton:hover { filter: brightness(1.08); }
button:active { filter: brightness(.92); }
button.mini { padding: 8px 14px; font-size: 13px; font-weight: 500;
  background: var(--sk-panel); color: var(--sk-texto);
  border: 1px solid var(--sk-borde); }
button:disabled { opacity: .6; cursor: not-allowed; }
.err { min-height: 18px; color: #fb7185; font-size: 13px; }
.ayuda { color: var(--sk-suave); font-size: 12.5px; line-height: 1.45; }
/* ---- grupos (prueba gratis, recuperar, externos) ---- */
.grupo { display: none; flex-direction: column; gap: 14px; }
/* El JS original muestra los grupos con display:block (no lo cambiamos: es
   comportamiento suyo). Como aquí el grupo es una columna flexible, block
   también tiene que apilar; si no, los hijos se pondrían en fila. */
.grupo[style*="block"] { display: flex; }
.grupo h2 {
  margin: 0; font-size: 16px; font-weight: 700; color: var(--sk-texto);
}
.pie { margin: 2px 0 0; color: var(--sk-suave); font-size: 12px; text-align: center; }
a { color: var(--sk-acento); }
html[data-tema="dia"] a { color: #6d28d9; }
/* ---- móvil: una columna, todo accesible ---- */
@media (max-width: 860px) {
  body { padding: 16px 12px; align-items: flex-start; }
  .tarjeta { grid-template-columns: 1fr; max-width: 520px; }
  .zona { padding: 24px 20px; }
  .zona + .zona { border-left: 0; border-top: 1px solid var(--sk-borde); }
}
@media (prefers-reduced-motion: reduce) {
  * { transition: none !important; }
}
</style></head><body><form class="tarjeta" id="f">
<div class="zona">
  <h1 class="marca"><img src="img/icono-64.png?v=ICONV" alt="">
    <span class="brillo">SkateDS</span></h1>
  <p class="sub">%s</p>
  <div class="entrada">
    <label>Usuario<input type="text" id="usuario" autocomplete="username"
     autofocus></label>
    <label>Clave<input type="password" id="clave" autocomplete="%s"></label>
    %s
    <!--CASILLAS-->
    <button type="submit" id="btn">%s</button>
    <div class="err" id="err"></div>
  </div>
  <a href="#" id="lnk_recuperar" style="display:none">&#191;Has olvidado tu
   contrase&#241;a?</a>
  <p class="pie">created by <a href="mailto:detect.studio.pro@gmail.com">DetectStudio</a></p>
</div>
<div class="zona">
  <div class="grupo" id="grupo_libre" style="display:none">
    <h2>Prueba gratuita</h2>
    <p class="ayuda">Escribe tu correo y te enviamos un código de un solo uso.
     Con él entras durante 7 días, sin tarjeta.</p>
    <label>Correo electrónico
    <input type="email" id="free_email" autocomplete="email" placeholder="tu@correo.es">
    </label>
    <button type="button" id="btn_free" class="mini">Solicitar código</button>
    <label>Código recibido
    <input type="text" id="free_codigo" inputmode="numeric" autocomplete="one-time-code"
           maxlength="10" placeholder="<!--LARGO_CODIGO--> cifras del correo">
    </label>
    <button type="button" id="btn_free_verify" class="mini">Verificar y entrar</button>
    <button type="button" id="btn_free_reenvio" class="mini">Reenviar código</button>
    <div class="ayuda" id="free_msg"></div>
    <h2>Activar clave Pro</h2>
    <label>Clave Pro
    <input type="text" id="pro_clave" autocomplete="off" placeholder="Clave de 12 caracteres">
    </label>
    <button type="button" id="btn_pro" class="mini">Activar clave Pro</button>
    <div class="ayuda" id="pro_msg"></div>
  </div>
  <div class="grupo" id="grupo_recuperar" style="display:none">
    <h2>&#191;Has olvidado tu contrase&#241;a?</h2>
    <p class="ayuda">Te enviamos un código a tu correo y lo escribes aquí, con la
    contraseña nueva. El código caduca y sólo se usa una vez.</p>
      <p class="ayuda">Si tu cuenta se creó con tu correo (la prueba gratuita)
      y no tiene contraseña, aquí puedes ponerla: después entrarás con ese
      mismo correo y esa contraseña.</p>
    <label>Correo de la cuenta
    <input type="email" id="rec_email" autocomplete="email" placeholder="tu@correo.es">
    </label>
    <button type="button" id="btn_rec_enviar">Enviarme un código</button>
    <label>Código del correo
    <input type="text" id="rec_codigo" inputmode="numeric" autocomplete="one-time-code"
           maxlength="10" placeholder="<!--LARGO_CODIGO--> cifras del correo">
    </label>
    <label>Contraseña nueva (8 caracteres o más)
    <input type="password" id="rec_clave" autocomplete="new-password">
    </label>
    <button type="button" id="btn_rec_cambiar">Cambiar la contraseña</button>
    <div class="ayuda" id="rec_msg"></div>
    <button type="button" id="btn_rec_volver" class="mini">Volver a la entrada</button>
  </div>
  <div class="grupo" id="grupo_externos" style="display:none">
    <h2>O entra con</h2>
    <p class="ayuda" id="ext_msg"></p>
    <div class="botones" id="ext_botones"></div>
  </div>
</div>
</form><script>
// Tema de la pantalla de entrada: se lee la misma clave que usa la app
// (mds_tema) y, si está en "auto", la hora del día. Se aplica antes de
// pintar para que no haya un fogonazo negro al abrir.
(function () {
  try {
    var t = localStorage.getItem("mds_tema") || "auto";
    if (!t || t === "auto") {
      // La MISMA regla por horas que js/motores/tema.js: de 7:00 a 19:59
      // claro, el resto oscuro. No depende del «modo oscuro» del sistema:
      // a las 10:41 de la mañana se entra en claro. Si se cambia aquí,
      // se cambia allí.
      var h = new Date().getHours();
      t = (h >= 7 && h < 20) ? "dia" : "noche";
    }
    document.documentElement.setAttribute("data-tema", t);
  } catch (e) { /* sin localStorage: se queda el oscuro de siempre */ }
})();

function enviar(ruta, datos) {
  fetch("/api/" + ruta, {method: "POST",
    headers: {"Content-Type": "application/json"},
    body: JSON.stringify(datos)})
  .then(function (r) { return r.json().then(function (j) { return {s: r.status, j: j}; }); })
  .then(function (x) {
    if (x.s === 200) { location.href = "/"; return; }
    var err = document.getElementById("err");
    err.textContent = x.j && x.j.error ? x.j.error : "No se pudo entrar.";
    var b = document.getElementById("btn");
    if (b) b.disabled = false;   // permitir reintentar con la clave correcta
  })
  .catch(function () {
    document.getElementById("err").textContent = "Error de red.";
    var b = document.getElementById("btn");
    if (b) b.disabled = false;
  });
}
// Mostrar contraseña: cambia el tipo del campo para poder leerlo.
var ver = document.getElementById("ver_clave");
if (ver) {
  ver.addEventListener("change", function () {
    var c = document.getElementById("clave");
    c.type = ver.checked ? "text" : "password";
    c.focus();
  });
}
// Recordar sesión: marcada (por defecto) la sesión se guarda 30 días y
// sobrevive a los reinicios de la app; desmarcada, se pierde al cerrar el
// navegador. El servidor es quien decide, según lo que se le mande.
var rec = document.getElementById("recordar");

document.getElementById("f").addEventListener("submit", function (ev) {
  ev.preventDefault();
  var u = document.getElementById("usuario").value.trim();
  var c = document.getElementById("clave").value;
  var c2 = %s;
  var err = document.getElementById("err");
  if (!u || !c) { err.textContent = "Rellena usuario y clave."; return; }
  if (c2 !== null && c !== c2) { err.textContent = "Las claves no coinciden."; return; }
  var btn = document.getElementById("btn");
  btn.disabled = true; err.textContent = "";
  enviar("%s", {usuario: u, clave: c,
                recordar: !!(rec && rec.checked)});
});
// Longitud REAL del código, que la manda el servidor con la configuración
// que esté en vigor. Si se cambia free_codigo_largo, la pantalla lo dice.
var FREE_LARGO = <!--LARGO_CODIGO-->;
// grupo libre/pro: solo si ya existe el usuario admin
if (%s) {
  document.getElementById("grupo_libre").style.display = "block";
  function freeMsg(t) { var m = document.getElementById("free_msg"); if (m) m.textContent = t; }
  function freeDisp() {
    var d = localStorage.getItem("mds.dispositivo");
    if (!d) {
      d = "d" + Date.now().toString(36) + Math.random().toString(36).slice(2, 12);
      localStorage.setItem("mds.dispositivo", d);
    }
    return d;
  }
  function freePost(ruta, datos) {
    return fetch("/api/free/" + ruta, {method: "POST",
      headers: {"Content-Type": "application/json"},
      body: JSON.stringify(datos)})
      .then(function (r) { return r.json(); });
  }
  document.getElementById("btn_free").addEventListener("click", function () {
    pedirCodigo();
  });
  document.getElementById("btn_free_reenvio").addEventListener("click",
      function () { pedirCodigo(); });
  function pedirCodigo() {
    var email = document.getElementById("free_email").value.trim();
    if (!email) { freeMsg("Escribe tu correo."); return; }
    freeMsg("Enviando el código…");
    freePost("solicitar", {email: email, dispositivo: freeDisp()})
      .then(function (j) {
        if (!j.ok) { freeMsg(j.error || "No se pudo iniciar la prueba."); return; }
        if (j.access_token) { freeEntrar(j.access_token); return; }
        if (j.enviado) {
          freeMsg("Te hemos enviado un correo con un código de " +
                  FREE_LARGO + " cifras. Escríbelo aquí y pulsa " +
                  "«Verificar el código y entrar».");
        } else {
          freeMsg("Solicitud registrada, pero no se pudo enviar el correo: " +
                  (j.detalle || "configura el correo del administrador"));
        }
      })
      .catch(function () { freeMsg("Error de red."); });
  }
  function freeEntrar(token) {
    fetch("/api/entrar_free", {method: "POST",
      headers: {"Content-Type": "application/json"},
      body: JSON.stringify({access_token: token, dispositivo: freeDisp()})})
      .then(function (r) { return r.json().then(function (j) { return {s: r.status, j: j}; }); })
      .then(function (x) {
        if (x.s === 200) { location.href = "/"; return; }
        freeMsg(x.j && x.j.error ? x.j.error : "No se pudo entrar.");
      })
      .catch(function () { freeMsg("Error de red."); });
  }
  document.getElementById("btn_free_verify").addEventListener("click", function () {
    var email = document.getElementById("free_email").value.trim();
    var codigo = document.getElementById("free_codigo").value.trim();
    if (!email) { freeMsg("Escribe tu correo."); return; }
    if (!codigo) { freeMsg("Escribe el código que te ha llegado por correo."); return; }
    freeMsg("Comprobando el código…");
    freePost("verificar", {email: email, codigo: codigo, dispositivo: freeDisp()})
      .then(function (j) {
        if (!j.ok) {
          freeMsg(j.error || "Código no válido.");
          if (j.error && /caducado|demasiados/i.test(j.error)) {
            freeMsg(j.error + " Pulsa «Enviar otro código» para recibir uno nuevo.");
          }
          return;
        }
        freeEntrar(j.access_token);
      })
      .catch(function () { freeMsg("Error de red."); });
  });
  /* ---- Activar clave Pro (endpoint real de la app: /api/clave_pro/activar).
     Usa el mismo identificador de dispositivo que la prueba gratis
     (freeDisp), para no inventar otro mecanismo. ---- */
  (function () {
    var btn = document.getElementById("btn_pro");
    var campo = document.getElementById("pro_clave");
    var msg = document.getElementById("pro_msg");
    if (!btn || !campo) return;
    function proMsg(t) { if (msg) msg.textContent = t; }
    btn.addEventListener("click", function () {
      var clave = campo.value.trim();
      if (!clave) { proMsg("Escribe la clave Pro."); return; }
      btn.disabled = true;
      proMsg("Comprobando la clave…");
      fetch("/api/clave_pro/activar", {method: "POST",
        headers: {"Content-Type": "application/json"},
        body: JSON.stringify({clave: clave, dispositivo: freeDisp()})})
        .then(function (r) { return r.json().then(function (j) { return {s: r.status, j: j}; }); })
        .then(function (x) {
          btn.disabled = false;
          if (x.s === 200) {
            proMsg("Clave Pro activada. Ya puedes entrar con tu usuario.");
            return;
          }
          proMsg((x.j && x.j.error) || "No se pudo activar la clave.");
        })
        .catch(function () { btn.disabled = false; proMsg("Error de red."); });
    });
    if (campo) campo.addEventListener("input", function () {
      var b = document.getElementById("btn");
      if (b) b.disabled = false;
    });
  });
}
// Proveedores externos: se pregunta al servidor QUÉ está operativo y sólo se
// enseña eso. Un botón que lleve a un acceso desactivado sería engañoso.
(function () {
  // Logotipos oficiales en SVG en línea (el CSS les da el tamaño). Google: la
  // "G" de cuatro colores. Microsoft: los cuatro cuadros. Apple: la manzana (va
  // en currentColor para que herede el color del texto). Son los mismos dibujos
  // que usan los proveedores en sus propias páginas de acceso.
  var LOGOS_OIDC = {
    google: '<svg viewBox="0 0 48 48" width="18" height="18" ' +
      'aria-hidden="true" focusable="false">' +
      '<path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 ' +
      '2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.94 13.7 ' +
      '17.95 9.5 24 9.5z"/><path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09' +
      '-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 ' +
      '7.09-10.36 7.09-17.65z"/><path fill="#FBBC05" d="M10.53 28.59c-.48-1.45' +
      '-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 ' +
      '3.88.92 7.54 2.56 10.78l7.97-6.19z"/><path fill="#34A853" d="M24 48c6.48 0 ' +
      '11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.04 0-11.18' +
      '-4.14-13.01-9.83l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/></svg>',
    microsoft: '<svg viewBox="0 0 23 23" width="17" height="17" ' +
      'aria-hidden="true" focusable="false">' +
      '<path fill="#F25022" d="M1 1h10v10H1z"/><path fill="#7FBA00" d="M12 1h10v10' +
      'H12z"/><path fill="#00A4EF" d="M1 12h10v10H1z"/><path fill="#FFB900" ' +
      'd="M12 12h10v10H12z"/></svg>',
    apple: '<svg viewBox="0 0 24 24" width="17" height="17" ' +
      'aria-hidden="true" focusable="false" fill="currentColor">' +
      '<path d="M16.36 12.79c.02 2.7 2.36 3.6 2.4 3.61-.02.06-.38 1.3-1.24 ' +
      '2.58-.75 1.1-1.53 2.2-2.77 2.22-1.21.02-1.6-.72-2.99-.72-1.38 0-1.81.7' +
      '-2.96.74-1.19.04-2.09-1.19-2.85-2.29-1.65-2.39-2.91-6.76-1.22-9.71.84' +
      '-1.47 2.35-2.4 3.98-2.42 1.17-.02 2.28.79 3 .79.71 0 2.06-.98 3.48-.83' +
      '.59.02 2.24.21 3.3 1.62-.09.05-1.97 1.15-1.95 3.41M14.3 4.6c.63-.76 ' +
      '1.06-1.82.94-2.88-.94.04-2.07.63-2.74 1.39-.6.68-1.13 1.78-.99 2.83 ' +
      '1.05.08 2.13-.53 2.79-1.34"/></svg>'
  };
  var grupo = document.getElementById("grupo_externos");
  var caja = document.getElementById("ext_botones");
  var msg = document.getElementById("ext_msg");
  if (!grupo || !caja) return;
  fetch("/api/oidc/estado").then(function (r) { return r.json(); })
    .then(function (j) {
      var provs = (j && j.proveedores) || {};
      var listos = Object.keys(provs).filter(function (k) {
        return provs[k].operativo;
      });
      if (!listos.length) {
        // Nada configurado: no se ensena el grupo. El acceso tradicional y el
        // Free siguen ahi, que es lo importante.
        grupo.style.display = "none";
        return;
      }
      grupo.style.display = "block";
      caja.innerHTML = listos.map(function (k) {
          return '<a class="boton-externo" href="/api/oidc/' + k +
            '/empezar">' + (LOGOS_OIDC[k] || "") +
            "<span>Entrar con " + provs[k].nombre + "</span></a>";
        }).join("");
      // Resultado de la vuelta del proveedor, si lo hay.
      var q = new URLSearchParams(location.search);
      if (q.get("oidc_ok")) {
        msg.textContent = "Acceso con " + q.get("oidc_ok") + " completado.";
        setTimeout(function () { location.href = "/"; }, 800);
      } else if (q.get("oidc_error")) {
        msg.textContent = "No se pudo completar el acceso: " +
          q.get("oidc_error");
      }
    })
    .catch(function () { grupo.style.display = "none"; });
  })();

// recuperación de contraseña: código por correo, sin enlaces que entren solos
(function () {
  var lnk = document.getElementById("lnk_recuperar");
  var grupo = document.getElementById("grupo_recuperar");
  var msg = document.getElementById("rec_msg");
  if (!lnk || !grupo) return;
  function texto(t) { if (msg) msg.textContent = t; }
  function volver() {
    grupo.style.display = "none";
    document.getElementById("grupo_libre").style.display = "block";
    texto("");
  }
  lnk.style.display = "inline";
  lnk.addEventListener("click", function (ev) {
    ev.preventDefault();
    grupo.style.display = "block";
    document.getElementById("grupo_libre").style.display = "none";
    texto("");
  });
  document.getElementById("btn_rec_volver").addEventListener("click", volver);
  document.getElementById("btn_rec_enviar").addEventListener("click",
      function () {
    var email = document.getElementById("rec_email").value.trim();
    if (!email) { texto("Escribe el correo de tu cuenta."); return; }
    texto("Enviando el código…");
    fetch("/api/acceso/recuperar", {method: "POST",
      headers: {"Content-Type": "application/json"},
      body: JSON.stringify({email: email})})
      .then(function (r) { return r.json().then(function (j) {
        return {s: r.status, j: j}; }); })
      .then(function (x) {
        if (!x.j.ok) { texto(x.j.error || "No se pudo enviar el código.");
                       return; }
        if (x.j.enviado) {
          texto("Te hemos enviado un código. Escríbelo abajo con la " +
                "contraseña nueva y pulsa «Cambiar la contraseña».");
        } else {
          texto(x.j.detalle || "No se pudo enviar el correo.");
        }
      })
      .catch(function () { texto("Error de red."); });
  });
  document.getElementById("btn_rec_cambiar").addEventListener("click",
      function () {
    var email = document.getElementById("rec_email").value.trim();
    var codigo = document.getElementById("rec_codigo").value.trim();
    var clave = document.getElementById("rec_clave").value;
    if (!email || !codigo) {
      texto("Escribe el correo y el código que te ha llegado.");
      return;
    }
    if (clave.length < 8) {
      texto("La contraseña necesita 8 caracteres o más.");
      return;
    }
    texto("Cambiando la contraseña…");
    fetch("/api/acceso/restablecer", {method: "POST",
      headers: {"Content-Type": "application/json"},
      body: JSON.stringify({email: email, codigo: codigo, clave: clave})})
      .then(function (r) { return r.json().then(function (j) {
        return {s: r.status, j: j}; }); })
      .then(function (x) {
        if (!x.j.ok) {
          /* Cada código sirve para una sola cosa. El que manda el
             administrador desde Administración es para ENTRAR; el de esta
             pantalla es para CAMBIAR LA CONTRASEÑA. Si se cruzan, se dice:
             antes el usuario se quedaba con «código incorrecto» y ninguna
             explicación. */
          if (/incorrecto|no válido/i.test(x.j.error || "")) {
            texto(x.j.error + " El código de esta pantalla se pide aquí, " +
                  "con «Enviarme un código»: el que envía el administrador " +
                  "para entrar es otro y no vale para cambiar la contraseña.");
            return;
          }
          if (/caducado|demasiados/i.test(x.j.error || "")) {
            texto(x.j.error + " Pulsa «Enviarme un código» para recibir " +
                  "uno nuevo.");
            return;
          }
          texto(x.j.error || "No se pudo cambiar la contraseña.");
          return;
        }
          texto("Contraseña cambiada. Ya puedes entrar con \u00ab" +
                (x.j.usuario || "tu cuenta") + "\u00bb y la contraseña nueva.");
        document.getElementById("rec_clave").value = "";
        document.getElementById("rec_codigo").value = "";
      })
      .catch(function () { texto("Error de red."); });
  });
})();

// al escribir, rehabilitar el botón de entrada
["usuario", "clave", "clave2"].forEach(function (id) {
  var el = document.getElementById(id);
  if (el) el.addEventListener("input", function () {
    var b = document.getElementById("btn");
    if (b) b.disabled = false;
  });
});
</script></body></html>""" % (
        titulo,
        texto,
        "current-password" if not crear else "new-password",
        campo_clave2,
        "Entrar" if not crear else "Crear usuario",
        "null" if not crear else 'document.getElementById("clave2").value',
        accion,
        "true" if not crear else "false",
    )
    # La longitud del código la decide la configuración, no el HTML: se
    # sustituye aquí para que la pantalla diga siempre la verdad.
    try:
        largo = _free_cfg_codigo()["largo"]
    except Exception:
        largo = 6
    # El favicon se versiona con la versión de la app: así Safari y Chrome
    # vuelven a pedirlo cuando cambia, en vez de quedarse con el de antes
    # (el síntoma era la pestaña con el pato de DuckDNS).
    from importlib import util as _util

    # Respaldo si falta `version.txt`: la fuente de verdad es el fichero
    # (hoy 15.18.1, versión del árbol). Este número solo se usa si ese
    # fichero no se puede leer, así que debe decir lo que lleva el árbol.
    _v = "15.18.1"
    try:
        with open(os.path.join(BASE, "version.txt"), encoding="utf-8") as _f:
            _v = _f.read().strip() or _v
    except Exception:
        pass
    salida = (
        _html.replace("<!--CASILLAS-->", casillas)
        .replace("<!--LARGO_CODIGO-->", str(int(largo)))
        .replace("ICONV", _v)
    )
    if idioma and idioma != "es":
        salida = salida.replace('<html lang="es">', '<html lang="%s">' % idioma)
        # De la frase más larga a la más corta: si no, «Clave Pro» se
        # aplicaría dentro de «Clave Pro activada. Ya puedes entrar…» y la
        # frase larga se quedaría a medio traducir.
        for es in sorted(LOGIN_TXT, key=len, reverse=True):
            trad = LOGIN_TXT[es]
            if trad.get(idioma) and trad[idioma] != es:
                salida = salida.replace(es, trad[idioma])
    return salida


# =====================================================================
# Recopilación de normativa (descubrimiento en segundo plano)
# =====================================================================
#
# Por qué en segundo plano: una pasada completa tarda varios minutos (hay PDF
# de 13 MB y hay que leerlos para saber si han cambiado). Si eso se hiciera al
# abrir la app, la página se quedaría esperando y el usuario pensaría que está
# colgada. Aquí no se espera nunca:
#
#   · el estado está siempre en un fichero, y se lee al instante;
#   · el trabajo lo hace un hilo aparte, que va anotando conforme avanza;
#   · el botón de la app lanza la tarea y vuelve enseguida.
#
# Lo que se respeta en todo momento (está en el motor, no aquí):
#   robots.txt, Crawl-delay, ritmo pausado, peticiones condicionales y nada de
#   credenciales ni de acceso a lo privado.

RUTA_REGISTRO = os.path.join(DATOS, "registro_normativa.json")
RUTA_ESTADO_NORM = os.path.join(DATOS, "descubrimiento_estado.json")
_HILO_NORMATIVA = None
_CANDADO_NORMATIVA = threading.Lock()


def _leer_estado_normativa():
    try:
        with open(RUTA_ESTADO_NORM, "r", encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return {
            "accion": None,
            "organismo": None,
            "hechos": [],
            "terminado": None,
            "error": None,
            "ultima_pasada_completa": None,
        }


def _guardar_estado_normativa(estado):
    try:
        tmp = RUTA_ESTADO_NORM + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(estado, f, ensure_ascii=False)
        os.replace(tmp, RUTA_ESTADO_NORM)
    except Exception:
        pass


def _motor_normativa():
    """Carga el motor de descubrimiento. Si no está, se dice y se sigue.

    El motor (`herramientas/descubridor.py`) es parte de la aplicación, no una
    herramienta de desarrollo: sin él no se puede recopilar normativa. Se busca
    en los sitios donde puede estar según cómo se haya instalado:

      · `<paquete>/herramientas/` — instalación empaquetada (producción);
      · `<repo>/herramientas/`    — desarrollo, servidor.py en la raíz;
      · un nivel por encima       — servidor.py dentro de una subcarpeta.

    Antes solo se miraba el primero, así que en la instalación empaquetada el
    motor «no estaba» aunque el fichero vinía con el paquete: ese era el fallo
    que dejaba el botón «Comprobar si han cambiado» sin motor."""
    try:
        cands = [
            os.path.join(BASE, "herramientas"),
            os.path.join(os.path.dirname(BASE), "herramientas"),
        ]
        for ruta in cands:
            if os.path.isfile(os.path.join(ruta, "descubridor.py")):
                if ruta not in sys.path:
                    sys.path.insert(0, ruta)
                import descubridor

                return descubridor
        return None
    except Exception:
        return None


def _trabajo_normativa(accion, organismos):
    """Lo que hace el hilo. Va dejando rastro en el fichero de estado."""
    estado = _leer_estado_normativa()
    estado["accion"] = accion
    estado["iniciado"] = time.time()
    estado["organismo"] = organismos[0] if organismos else "(todos)"
    estado["hechos"] = []
    estado["error"] = None
    _guardar_estado_normativa(estado)

    D = _motor_normativa()
    if D is None:
        estado["error"] = (
            "el motor de descubrimiento no está disponible "
            "(falta herramientas/descubridor.py)"
        )
        estado["terminado"] = time.time()
        _guardar_estado_normativa(estado)
        return

    def anotar(clave, *mensajes):
        estado["organismo"] = clave
        estado["hechos"] = (estado.get("hechos") or [])[-40:] + [
            "%s: %s" % (clave, " ".join(str(m) for m in mensajes))
        ]
        _guardar_estado_normativa(estado)

    try:
        reg = D.Registro(RUTA_REGISTRO)
        if accion == "comprobar":
            estado["organismo"] = "(comprobación)"
            _guardar_estado_normativa(estado)
            r = D.comprobar_registro(reg, verboso=False)
            reg.guardar()
            estado["hechos"].append(
                "Comprobados %d documento(s): %d con cambios, %d sin acceso."
                % (r["revisados"], len(r["cambios"]), r["errores"])
            )
            for c in r["cambios"]:
                estado["hechos"].append(
                    "  \u26a0 CAMBIADO: %s" % (c.get("titulo", "")[:60])
                )
        else:
            claves = organismos or list(D.ORGANISMOS.keys())
            total = 0
            for clave in claves:
                cfg = D.ORGANISMOS.get(clave)
                if not cfg:
                    continue
                r = D.Rastreador(clave, cfg, reg, progreso=anotar)
                total += r.pasar()
                # Se guarda tras cada organismo: si la app se para a mitad de
                # una pasada larga, no se pierde lo ya encontrado.
                reg.guardar()
            reg.guardar()
            estado["hechos"].append("Documentos nuevos encontrados: %d" % total)
            estado["ultima_pasada_completa"] = time.time()
        estado["terminado"] = time.time()
    except Exception as e:
        estado["error"] = str(e)[:200]
        estado["terminado"] = time.time()
    _guardar_estado_normativa(estado)


def lanzar_normativa(accion="descubrir", organismos=None):
    """Arranca el trabajo y vuelve al instante. Nunca bloquea."""
    global _HILO_NORMATIVA
    with _CANDADO_NORMATIVA:
        if _HILO_NORMATIVA and _HILO_NORMATIVA.is_alive():
            return False, "ya hay una revisión en marcha"
        _HILO_NORMATIVA = threading.Thread(
            target=_trabajo_normativa, args=(accion, organismos), daemon=True
        )
        _HILO_NORMATIVA.start()
    return True, "revisión lanzada; se va haciendo en segundo plano"


def resumen_normativa():
    """Lo que se le enseña al admin. Se lee del disco: instantáneo."""
    reg = {}
    try:
        with open(RUTA_REGISTRO, "r", encoding="utf-8") as f:
            reg = json.load(f)
    except Exception:
        pass
    documentos = reg.get("documentos") or []
    por_org = {}
    for d in documentos:
        por_org.setdefault(d.get("organismo", "?"), []).append(d)
    D = _motor_normativa()
    nombres = D.ORGANISMOS if D else {}
    resumen_org = []
    for clave in sorted(nombres):
        cfg = nombres[clave]
        docs = por_org.get(clave, [])
        o = (reg.get("organismos") or {}).get(clave, {})
        resumen_org.append(
            {
                "clave": clave,
                "nombre": cfg.get("nombre", clave),
                "ambito": cfg.get("ambito", "?"),
                "sitio": cfg.get("sitio", ""),
                "documentos": len(docs),
                "lista": [
                    {
                        "titulo": d.get("titulo", ""),
                        "url": d.get("url", ""),
                        "temporada": d.get("temporada"),
                        "temporada_del_nombre": d.get("temporada_del_nombre"),
                        "temporadas_coinciden": d.get("temporadas_coinciden"),
                        "bytes": d.get("bytes"),
                        "sha": (d.get("sha256_texto") or "")[:12],
                        "sha_antes": (d.get("sha256_texto_antes") or "")[:12],
                        "estado": d.get("estado", ""),
                        "pertinencia": d.get("pertinencia"),
                        "dudoso": bool(d.get("dudoso")),
                        "copia_de": d.get("copia_de_titulo"),
                        "texto_extraible": d.get("texto_extraible"),
                        "metodo": d.get("metodo", ""),
                        "descubierto": d.get("descubierto", ""),
                        "visto": d.get("veces_visto"),
                        "ultima_vez": d.get("ultima_vez"),
                    }
                    for d in sorted(
                        docs,
                        key=lambda x: (
                            -(x.get("pertinencia") or 0),
                            x.get("titulo", ""),
                        ),
                    )
                ],
                "cambiados": len([d for d in docs if d.get("estado") == "CAMBIADO"]),
                "copias": len([d for d in docs if d.get("copia_de")]),
                "nuevos": len([d for d in docs if d.get("estado") == "nuevo"]),
                "sin_texto": len(
                    [d for d in docs if d.get("texto_extraible") is False]
                ),
                "sin_documento": o.get("sin_documento", cfg.get("sin_documento", "")),
                "sin_acceso": o.get("sin_acceso", [])[:5],
                "rastreo_automatico": o.get("rastreo_automatico", ""),
                "robots": o.get("robots", {}),
                "descubierto_por": o.get("descubierto_por", ""),
                "ultima_pasada": o.get("ultima_pasada"),
            }
        )
    return {
        "total_documentos": len(documentos),
        "organismos": resumen_org,
        "estado": _leer_estado_normativa(),
        "actualizado": reg.get("actualizado"),
        "incidencias": (reg.get("incidencias") or [])[-10:],
        "registro_vacio": not documentos,
    }


# Cada cuánto se revisa la normativa por su cuenta, sin que nadie pulse nada.
NORMA_HORAS_COMPROBAR = 6  # pasada barata: ¿ha cambiado lo que ya hay?
NORMA_HORAS_DESCUBRIR = 168  # una semana: buscar documentos nuevos
NORMA_ORGANISMOS_POR_PASADA = 2  # por turno, para no cargar los sitios


def hilo_normativa_periodico():
    """Revisa la normativa por su cuenta, de forma indefinida.

    Dos ritmos, porque los costes son distintos:

      · **comprobar** (cada 6 h): mira si los documentos que ya tenemos han
        cambiado. Es barato porque son peticiones condicionales: si el
        servidor dice «igual», no baja el fichero entero.

      · **descubrir** (cada semana): sale a buscar documentos nuevos. Es caro
        (hay PDF de 13 MB), así que va a trozos: cada vez un par de
        organismos, dando la vuelta a la lista. Así el trabajo se reparte en el
        tiempo en vez de concentrated en un rato, y los sitios reciben
        visitas espaciadas.

    Espera media hora al encender, para no competir con el arranque de la app.
    Y nunca bloquea: usa el mismo lanzador que el botón del admin.
    """
    try:
        time.sleep(1800)
    except Exception:
        return
    ultimo_comprobar = 0
    ultimo_descubrir = 0
    while True:
        ahora = time.time()
        try:
            D = _motor_normativa()
            if D is not None:
                if ahora - ultimo_comprobar > NORMA_HORAS_COMPROBAR * 3600:
                    ultimo_comprobar = ahora
                    lanzar_normativa("comprobar")

                if ahora - ultimo_descubrir > NORMA_HORAS_DESCUBRIR * 3600:
                    ultimo_descubrir = ahora
                    # Se cogen los organismos que más tiempo llevan sin
                    # revisarse, para que la vuelta sea equitable.
                    claves = [
                        c
                        for c in D.ORGANISMOS
                        if D.ORGANISMOS[c].get("semillas")
                        or D.ORGANISMOS[c].get("sitemaps")
                    ]
                    if claves:
                        n = NORMA_ORGANISMOS_POR_PASADA
                        inicio = int(ahora // 86400) % len(claves)
                        elegidos = claves[inicio : inicio + n]
                        if not elegidos:
                            elegidos = claves[:n]
                        lanzar_normativa("descubrir", elegidos)
        except Exception:
            pass
        time.sleep(900)


def _version_actual():
    """La versión publicada (version.txt), para registros y diagnósticos."""
    try:
        return open(os.path.join(BASE, "version.txt"), encoding="utf-8").read().strip()
    except Exception:
        return "desconocida"


def diagnostico_entorno(cabeceras=None):
    """El entorno, con pruebas reales (versiones, binarios, disco, router).

    En OuiHeberg no hay shell: estas comprobaciones son la forma de ver de
    verdad qué hay instalado. Solo lectura: no modifica nada. Se usa desde la
    ruta de administración y al arrancar (para dejar constancia en datos/).
    """

    def correr(argv, timeout=15):
        try:
            p = subprocess.run(
                argv,
                capture_output=True,
                text=True,
                timeout=timeout,
                check=False,
                cwd=BASE,
            )
            return (p.stdout or "").strip()[:2000] or (p.stderr or "").strip()[:2000]
        except Exception as e:
            return "no ejecutable: %s" % str(e)[:120]

    try:
        version = (
            open(os.path.join(BASE, "version.txt"), encoding="utf-8").read().strip()
        )
    except Exception:
        version = "desconocida"
    try:
        import flm_arranque

        ruta_node = flm_arranque.RUTA_NODE
        router = flm_arranque.estado()
    except Exception:
        ruta_node = os.path.join(BASE, "bin", "node")
        router = {"instalado": False, "motivo": _msg("sin_modulo", cabeceras)}
    if not os.path.isfile(ruta_node):
        ruta_node = shutil.which("node") or ""
    oc = opencode_binario()
    return {
        "ts": time.strftime("%Y-%m-%d %H:%M:%S"),
        "version": version,
        "sistema": correr(["uname", "-a"]),
        "usuario": correr(["id"]),
        "home": os.environ.get("HOME", ""),
        "libc": correr(["ldd", "--version"]),
        "python": sys.version.split()[0],
        "nucleos": correr(["nproc"]),
        "node": {
            "ruta": ruta_node,
            "version": correr([ruta_node, "-v"]) if ruta_node else "no está",
        },
        "opencode": {
            "ruta": oc,
            "version": correr([oc, "--version"], 30) if oc else "no está",
        },
        "binarios_paquete": correr(["ls", "-l", os.path.join(BASE, "bin")]),
        "router": router,
        "disco": correr(["df", "-h", BASE]),
        "freellmapi_token": bool(ia_freellmapi_token()),
        "prueba_freellmapi": ia_comprobar_credencial("freellmapi"),
        "claves_ia": {
            "groq": os.path.isfile(ARCHIVO_IA_GROQ),
            "nvidia": os.path.isfile(ARCHIVO_IA_NVIDIA),
            "freellmapi": bool(ia_freellmapi_token()),
        },
    }


def diagnostico_opencode_detalle():
    """El descubrimiento de OpenCode, con el MOTIVO real si falla.

    No se ejecuta al arrancar: lanzar el cliente de OpenCode cuesta memoria
    (binario de 200 MB) y en el arranque solo se mira si está el ejecutable.
    Lo pide el administrador desde el panel o la ruta de diagnóstico.
    """
    d = descubrir_opencode(forzar=True)
    return {
        "ok": bool(d.get("ok")),
        "origen": d.get("origen", ""),
        "modelos": len(d.get("modelos") or []),
        "error": (d.get("error") or "")[:300],
    }


# ---------------- baja de avisos por correo ----------------
# Lo pidió el administrador: que un usuario pueda decir «no quiero recibir
# más mensajes» desde el propio correo, que al enviar se le excluya
# automáticamente, y que el administrador lo vea y pueda darle el alta otra
# vez si se arrepiente.
#
# La autorización es el TOKEN que lleva el enlace del pie de cada aviso: es
# un secreto por cuenta, guardado en usuarios.json. Sin sesión y sin token no
# se puede tocar nada; con él, solo esa cuenta.

TEXTOS_BAJA = {
    "es": {
        "titulo": "Avisos de SkateDS",
        "subtitulo": "Elige si quieres seguir recibiendo avisos por correo.",
        "baja": "No quiero recibir más avisos",
        "alta": "Sí, quiero volver a recibirlos",
        "estado_alta": "Ahora mismo ESTÁS suscrito a los avisos.",
        "estado_baja": "Ahora mismo NO recibes avisos.",
        "hecho_baja": "Hecho. A partir de ahora no recibirás más avisos.",
        "hecho_alta": "Hecho. Volverás a recibir los avisos.",
        "mal": "El enlace no es válido o ha caducado.",
        "cerrar": "Cerrar",
        "pie": "SkateDS · skateds.duckdns.org",
    },
    "ca": {
        "titulo": "Avisos de SkateDS",
        "subtitulo": "Tria si vols seguir rebent avisos per correu.",
        "baja": "No vull rebre més avisos",
        "alta": "Sí, vull tornar a rebre'ls",
        "estado_alta": "Ara mateix ESTÀS subscrit als avisos.",
        "estado_baja": "Ara mateix NO rebs cap avís.",
        "hecho_baja": "Fet. A partir d'ara no rebràs més avisos.",
        "hecho_alta": "Fet. Tornaràs a rebre els avisos.",
        "mal": "L'enllaç no és vàlid o ha caducat.",
        "cerrar": "Tancar",
        "pie": "SkateDS · skateds.duckdns.org",
    },
    "eu": {
        "titulo": "SkateDS-ko abisuak",
        "subtitulo": "Aukeratu abisuak jaso nahi dituzun ala ez.",
        "baja": "Ez dut abisu gehiagorik jaso nahi",
        "alta": "Bai, berriro jaso nahi ditut",
        "estado_alta": "Oraindik abisuetara harpidetuta ZAUDE.",
        "estado_baja": "Oraindik EZ duzu abisurik jasotzen.",
        "hecho_baja": "Egina. Hemendik ez duzu abisu gehiagorik jasoko.",
        "hecho_alta": "Egina. Abisuak berriro jasoko dituzu.",
        "mal": "Esteka baliogabea da edo iraungita dago.",
        "cerrar": "Itxi",
        "pie": "SkateDS · skateds.duckdns.org",
    },
    "gl": {
        "titulo": "Avisos de SkateDS",
        "subtitulo": "Elixe se queres seguir recibindo avisos por correo.",
        "baja": "Non quero recibir máis avisos",
        "alta": "Si, quero volver recibilos",
        "estado_alta": "Agora mesmo ESTÁS suscrito aos avisos.",
        "estado_baja": "Agora mesmo NON recibiches avisos.",
        "hecho_baja": "Feito. A partir de agora non recibirás máis avisos.",
        "hecho_alta": "Feito. Volverás recibir os avisos.",
        "mal": "A ligazón non é válida ou caducou.",
        "cerrar": "Pechar",
        "pie": "SkateDS · skateds.duckdns.org",
    },
}


def _cuenta_por_token(tok):
    """La cuenta (de cualquiera de los dos registros) dueña de un token.

    Devuelve `(registro, clave, cuenta)`:

      - registro "usuarios", clave = id de la cuenta en usuarios.json
      - registro "free", clave = id de la cuenta en el registro Free
      - None si el token no existe o no vale

    Existe porque las cuentas viven en DOS sitios: las de siempre en
    `usuarios.json` y las creadas por correo en el registro Free. Un token de
    baja tiene que servir para las dos, o el pie del correo le fallaría a
    media tabla de usuarios justo por dónde se guardó su cuenta.
    """
    tok = str(tok or "")
    if not tok:
        return None, None, None
    # Comparación de tiempo constante, como con las claves: con un `==` normal,
    # midiendo los tiempos de respuesta se podría adivinar un token a fuerza de
    # probar. Se recorre TODO el registro (no se sale al encontrar) para que el
    # tiempo no delate si el token estaba al principio o al final.
    encontrado = None
    for u in usuarios_leer():
        propio = str(u.get("token_baja") or "")
        if propio and hmac.compare_digest(propio, tok):
            encontrado = ("usuarios", u.get("id"), u)
    for uid, fu in (_free_leer().get("usuarios") or {}).items():
        propio = str(fu.get("token_baja") or "")
        if propio and hmac.compare_digest(propio, tok):
            encontrado = ("free", uid, fu)
    return encontrado if encontrado else (None, None, None)


def _baja_correo_ahora(u):
    """Marca la baja de avisos de una cuenta, con la FECHA.

    La fecha no es un adorno: es la única forma de saber desde cuándo alguien
    no recibe avisos, de explicárselo al administrador («lleva fuera desde
    tal día») y de no volver a mandarle nada «por error» creyendo que es un
    despiste reciente.
    """
    u["baja_correo"] = True
    u["baja_correo_ts"] = time.time()
    return u


def _baja_correo_quitar(u):
    """Vuelve a dar de alta los avisos: se borra la marca Y su fecha.

    Si se dejara la fecha, al mes de haberse arrepentido la cuenta seguiría
    pareciendo «dada de baja el día X», que ya no es verdad.
    """
    u["baja_correo"] = False
    u.pop("baja_correo_ts", None)
    return u


def _baja_correo_texto(u):
    """La fecha de la baja, lista para leer (o "" si no hay)."""
    ts = u.get("baja_correo_ts")
    if not ts:
        return ""
    try:
        return time.strftime("%Y-%m-%d %H:%M", time.localtime(float(ts)))
    except Exception:
        return ""


def _marcar_baja_correo(registro, clave, valor, origen="", quien=""):
    """Guarda la baja (o el alta) de avisos en el registro que toque.

    Devuelve True si se guardó. Los dos registros se guardan cada uno con su
    propia función: `usuarios_guardar` escribe usuarios.json y `_free_guardar`
    el registro Free.

    Cada cambio queda anotado en el historial de la cuenta (quién, cuándo,
    acción y por dónde se hizo). Sin eso, «¿quién se dio de baja y cuándo?»
    solo se podría responder de memoria.
    """
    if valor:
        if registro == "free":
            d = _free_leer()
            u = (d.get("usuarios") or {}).get(clave)
            if not u:
                return False
            _baja_correo_ahora(u)
            _historial_avisos_anotar(u, "baja", origen, quien)
            _free_guardar(d)
            return True
        lista = usuarios_leer()
        u = next((x for x in lista if x.get("id") == clave), None)
        if not u:
            return False
        _baja_correo_ahora(u)
        _historial_avisos_anotar(u, "baja", origen, quien)
        usuarios_guardar(lista)
        return True
    if registro == "free":
        d = _free_leer()
        u = (d.get("usuarios") or {}).get(clave)
        if not u:
            return False
        _baja_correo_quitar(u)
        _historial_avisos_anotar(u, "alta", origen, quien)
        _free_guardar(d)
        return True
    lista = usuarios_leer()
    u = next((x for x in lista if x.get("id") == clave), None)
    if not u:
        return False
    _baja_correo_quitar(u)
    _historial_avisos_anotar(u, "alta", origen, quien)
    usuarios_guardar(lista)
    return True


def _historial_avisos_anotar(u, accion, origen="", quien=""):
    """Apunta una acción de alta/baja en el historial de la cuenta.

    Campos: cuándo (epoch y fecha legible), qué («baja» o «alta»), por dónde
    («enlace» o «admin») y quién (el administrador que lo hizo, o el propio
    usuario cuando viene del enlace del correo).

    Se guarda lo más nuevo primero y se acota a 50 entradas: es un historial
    para consultar, no un fichero de registro que crecer sin límite.
    """
    try:
        u.setdefault("historial_avisos", [])
        u["historial_avisos"].insert(
            0,
            {
                "t": round(time.time(), 3),
                "fecha": time.strftime("%Y-%m-%d %H:%M:%S", time.localtime()),
                "accion": str(accion)[:10],
                "origen": str(origen)[:20],
                "quien": str(quien)[:60],
            },
        )
        if len(u["historial_avisos"]) > 50:
            del u["historial_avisos"][50:]
    except Exception:
        pass


def _nombre_para_saludo(u):
    """Con qué nombre se saluda a una cuenta en el correo.

    Las cuentas de siempre tienen un nombre de usuario; las creadas por correo
    se identifican por su direcci\u00f3n, as\u00ed que se saluda con la parte de
    la izquierda del arroba (quien@ejemplo.com -> "quien"), que es lo que
    cualquiera reconoce como suyo y no suelta la direcci\u00f3n completa.
    """
    nom = str(u.get("usuario") or "").strip()
    if not nom:
        nom = str(u.get("email") or "").strip()
    if "@" in nom:
        nom = nom.split("@", 1)[0].strip() or nom
    return nom[:60]


def _historial_avisos_lineas(u):
    """El historial de una cuenta, listo para mostrar (lo nuevo primero)."""
    salida = []
    for e in u.get("historial_avisos") or []:
        if not isinstance(e, dict):
            continue
        accion = "baja" if e.get("accion") == "baja" else "alta"
        origen = e.get("origen") or "?"
        quien = e.get("quien") or ""
        salida.append(
            {
                "fecha": e.get("fecha") or "",
                "accion": accion,
                "origen": origen,
                "quien": quien,
            }
        )
    return salida


def _token_baja_generico(u, registro):
    """Token de baja de una cuenta: se genera si no lo tiene.

    Vive junto a la cuenta (en usuarios.json o en el registro Free). Es lo que
    lleva el enlace del pie: quien lo tiene puede dar de baja ESA cuenta (y
    volver a darla de alta), y nadie más.
    """
    tok = str(u.get("token_baja") or "")
    if tok:
        return tok
    tok = secrets.token_hex(16)
    if registro == "free":
        d = _free_leer()
        for uid, fu in (d.get("usuarios") or {}).items():
            if uid == u.get("id"):
                fu["token_baja"] = tok
                break
        try:
            _free_guardar(d)
        except Exception:
            return ""
        return tok
    lista = usuarios_leer()
    for x in lista:
        if x.get("id") == u.get("id"):
            x["token_baja"] = tok
            break
    try:
        usuarios_guardar(lista)
    except Exception:
        return ""
    return tok


def _idioma_navegador(cabeceras=None):
    """Idioma con el que se pinta una página PÚBLICA.

    La cookie del selector si existe (es la que deja la app), y si no —alguien
    que abre el enlace desde el correo no la tiene— lo que diga el navegador
    en `Accept-Language`. De los cuatro que hay, por ese orden, y en español
    si no se reconoce ninguno: es el idioma original de la app y el que entiende
    todo el mundo que la usa."""
    if cabeceras is not None:
        try:
            c = http.cookies.SimpleCookie()
            c.load(cabeceras.get("Cookie") or "")
            m = c.get("mds_idioma")
            if m and m.value in ("es", "ca", "eu", "gl"):
                return m.value
        except Exception:
            pass
        try:
            bruto = (cabeceras.get("Accept-Language") or "").lower()
        except Exception:
            bruto = ""
        for idio in ("ca", "eu", "gl"):
            if idio in bruto:
                return idio
    return "es"


def _html_baja_correo(tok="", mensaje=None, es_error=False, idioma=None):
    """Página de baja/alta de avisos. Sin token (o con uno que no valga)
    muestra el aviso de error, que es lo único que se puede decir entonces."""
    import html as _h

    tok = str(tok or "")
    # Se busca en los DOS registros: el enlace del pie vale igual para una
    # cuenta de siempre que para una creada por correo.
    _reg, _clave, u = _cuenta_por_token(tok)
    if idioma is None:
        idioma = _idioma_navegador()
    t = TEXTOS_BAJA.get(idioma) or TEXTOS_BAJA["es"]
    if not u:
        cuerpo = (
            '<div class="caja"><h1>' + _h.escape(MARCA) + "</h1>"
            "<p>" + _h.escape(t["mal"]) + "</p>"
            '<p><a href="/">' + _h.escape(t["cerrar"]) + "</a></p></div>"
        )
    else:
        dado_baja = bool(u.get("baja_correo"))
        estado = t["estado_baja"] if dado_baja else t["estado_alta"]
        aviso = ""
        if mensaje:
            aviso = (
                '<p class="'
                + ("error" if es_error else "ok")
                + '">'
                + _h.escape(mensaje)
                + "</p>"
            )
        if dado_baja:
            accion, boton = "alta", t["alta"]
        else:
            accion, boton = "baja", t["baja"]
        cuerpo = (
            '<div class="caja"><h1>' + _h.escape(MARCA) + "</h1>"
            "<h2>" + _h.escape(t["titulo"]) + "</h2>"
            "<p>" + _h.escape(t["subtitulo"]) + "</p>"
            '<p class="estado">'
            + _h.escape(estado)
            + "</p>"
            + aviso
            + '<form method="post" action="/api/baja-correo">'
            '<input type="hidden" name="t" value="' + _h.escape(tok) + '">'
            '<input type="hidden" name="accion" value="' + accion + '">'
            '<button type="submit">' + _h.escape(boton) + "</button>"
            "</form>"
            '<p class="pie">' + _h.escape(t["pie"]) + "</p></div>"
        )
    return (
        '<!DOCTYPE html><html lang="' + idioma + '"><head><meta '
        'charset="utf-8"><meta name="viewport" content="width='
        'device-width,initial-scale=1"><title>'
        + _h.escape(t["titulo"])
        + " · "
        + _h.escape(MARCA)
        + "</title><style>"
        "body{margin:0;background:#f2f4f8;font-family:system-ui,-apple-"
        "system,'Segoe UI',Roboto,sans-serif;color:#1a1a2e;display:flex;"
        "align-items:center;justify-content:center;min-height:100vh;"
        "padding:20px}"
        ".caja{background:#fff;border:1px solid #dcdff0;border-radius:14px;"
        "padding:26px 24px;max-width:420px;width:100%;text-align:center}"
        "h1{margin:0 0 4px;font-size:20px}h2{margin:0 0 8px;font-size:16px}"
        "p{margin:8px 0;line-height:1.5}.estado{font-weight:600}"
        "button{margin-top:14px;background:#2b62c8;color:#fff;border:0;"
        "border-radius:8px;padding:11px 18px;font-size:15px;cursor:pointer}"
        "button:hover{filter:brightness(1.08)}"
        ".ok{color:#1e7a45}.error{color:#b3261e}a{color:#2b62c8}"
        ".pie{margin-top:16px;font-size:11.5px;color:#7c8299}"
        "</style></head><body>" + cuerpo + "</body></html>"
    )


class Manejador(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=BASE, **kwargs)

    def log_message(self, fmt, *args):
        # Los tokens de baja NUNCA van al registro. La línea de petición
        # lleva la dirección completa —`/baja-correo?t=...`—, así que se
        # tapa antes de escribir: un registro con tokens dentro es un registro
        # con el que cualquiera que lo lea puede darse de baja (o de alta) en
        # nombre de otro.
        try:
            msg = fmt % args
        except Exception:
            msg = " ".join(str(a) for a in args)
        try:
            msg = re.sub(r"([?&](t|token|tok|clave)=)[^&\s\"]+", r"\1<oculto>", msg)
        except Exception:
            pass
        sys.stderr.write("[servidor] %s\n" % msg)

    def _token_sesion(self):
        """Token de la cookie de sesión, sin validar nada más.

        Identifica LA sesión concreta, no la cuenta: es lo que hace falta para
        atar una vinculación a quien la empezó. Con sólo el `usuario_id` no
        basta, porque dos sesiones distintas (cerrar y abrir otra en otra
        pestaña) tendrían el mismo dueño.
        """
        crudo = self.headers.get("Cookie")
        if not crudo:
            return None
        try:
            c = http.cookies.SimpleCookie()
            c.load(crudo)
            morsel = c.get(COOKIE)
            return morsel.value if morsel else None
        except Exception:
            return None

    def _idioma_peticion(self):
        """Idioma de la petición, de la cookie que deja el selector de la app.
        Si no hay o no es de los cuatro, español."""
        try:
            crudo = self.headers.get("Cookie") or ""
            c = http.cookies.SimpleCookie()
            c.load(crudo)
            morsel = c.get("mds_idioma")
            if morsel and morsel.value in ("es", "ca", "eu", "gl"):
                return morsel.value
        except Exception:
            pass
        return "es"

    def _sesion_actual(self):
        """Sesión válida (dict con rol) o None (limpia caducadas)."""
        crudo = self.headers.get("Cookie")
        if not crudo:
            return None
        try:
            c = http.cookies.SimpleCookie()
            c.load(crudo)
            morsel = c.get(COOKIE)
            if not morsel:
                return None
            token = morsel.value
        except Exception:
            return None
        with _SESION_LOCK:
            ses = SESIONES.get(_hash_secreto(token))
            if ses is None:
                return None
            if ses["caduca"] < time.time():
                del SESIONES[_hash_secreto(token)]
                return None
            return ses

    def _es_https(self):
        """¿La conexión del navegador es HTTPS, aunque aquí sea HTTP?

        Auditoría 2026-12-21: en la VPS nginx termina el TLS y habla HTTP
        con este proceso (con_tls=False), así que la cookie de sesión salía
        SIN `Secure` y sin HSTS en producción. nginx escribe
        X-Forwarded-Proto con el esquema real; el puerto 8206 no está
        expuesto fuera (ufw: solo SSH y nginx), así que fiarse de esa
        cabecera es seguro aquí. En local sin proxy no viene y no cambia
        nada."""
        if getattr(self.server, "con_tls", False):
            return True
        proto = str(self.headers.get("X-Forwarded-Proto") or "").strip().lower()
        return proto.split(",")[0].strip() == "https"

    def _pon_cookie_sesion(self, token, expirar=False, de_sesion=False):
        # guarda la cookie pendiente; la emite _json DESPUÉS de send_response
        #
        # `Secure` solo cuando la conexión es de verdad HTTPS. Se decide con
        # `self.server.con_tls`, que main() pone a True solo si hay
        # certificado: la app también sirve en HTTP (el Mac en local, y la Pi
        # mientras no haya certificado), y una cookie marcada Secure sobre
        # HTTP plano NO se guarda: el usuario entraría, se cerraría la sesión
        # al instante y parecería un fallo de contraseña.
        #
        # `SameSite=Lax` ya impide el CSRS clásico en POST (las peticiones
        # entre sitios no envían la cookie); por eso no se ha metido un
        # bloqueo de Origin que, con la app detrás de los proxies de Home
        # Assistant, rechazaría llamadas legítimas de otro origen.
        flags = "Path=/; HttpOnly; SameSite=Lax"
        if self._es_https():
            flags += "; Secure"
        if de_sesion and not expirar:
            # Cookie de SESIÓN (sin Max-Age): el navegador la borra al
            # cerrarse. Auditoría 2026-12-21: antes «no recordar» ponía
            # Max-Age=0, que borra la cookie al instante — entrar sin
            # recordar dejaba la sesión inutilizable (401 a la primera).
            self._cookie_pendiente = "%s=%s; %s" % (COOKIE, token, flags)
            return
        self._cookie_pendiente = "%s=%s; %s; Max-Age=%d" % (
            COOKIE,
            token,
            flags,
            0 if expirar else SES_DIAS * 86400,
        )

    # ---------- Fuentes oficiales: ¿ha cambiado algún reglamento? ----------
    #
    # El botón «Buscar novedades» manda la lista de direcciones que tiene
    # registradas la app (World Skate, RFEP y cada federación). Aquí se mira
    # la fecha de modificación y el tamaño de cada una y se compara con lo que
    # se vio la última vez. Si algo ha cambiado, se avisa: el administrador
    # descarga el documento nuevo y actualiza los datos.
    #
    # NO se inventa nada: solo se dice «esto ha cambiado», que es un hecho
    # comprobable. Los datos los pone luego una persona con el documento delante.
    def _api_admin_fuentes(self):
        if not self._requiere_admin():
            self._json({"ok": False, "error": _msg("solo_admin", self.headers)}, 403)
            return
        if self._es_accion():
            return self._api_admin_fuentes_guardar()
        ruta = os.path.join(DATOS, "fuentes_estado.json")
        try:
            with open(ruta, "r", encoding="utf-8") as f:
                estado = json.load(f)
        except Exception:
            estado = {}
        self._json({"ok": True, "estado": estado})

    def _error_legible(self, error):
        """Los errores de red son técnicos y crípticos. Al administrador le
        sirve más una frase que se entienda, sin perder el detalle."""
        e = str(error or "")
        bajo = e.lower()
        if "certificate_verify_failed" in bajo or "unable to get local issuer" in bajo:
            return (
                "Este equipo no tiene los certificados de seguridad de "
                "internet (las autoridades de certificación). En la Raspberry "
                "habría que añadir el paquete ca-certificates."
            )
        if "timed out" in bajo or "timeout" in bajo:
            return "La página oficial tardó demasiado en responder."
        if (
            "name or service not known" in bajo
            or "nodename" in bajo
            or "getaddrinfo" in bajo
        ):
            return "No se pudo resolver el nombre de la página (sin DNS)."
        if "temporary failure in name resolution" in bajo:
            return "Este equipo no tiene conexión a internet ahora mismo."
        if "connection refused" in bajo:
            return "La página oficial rechazó la conexión."
        if "tlsv1_alert" in bajo or "ssl:" in bajo or "wrong version" in bajo:
            return (
                "La página oficial cortó la conexión segura. Suele pasar "
                "con servidores antiguos: no significa que el reglamento "
                "haya cambiado."
            )
        if "certificate has expired" in bajo:
            return (
                "El certificado de la página oficial ha caducado. Es un "
                "problema de la federación, no de la app."
            )
        return e[:80] if e else "sin detalles"

    def _mirar_fuente(self, url):
        """Fecha y tamaño de una dirección. Nunca lanza: si falla, lo dice."""
        info = {
            "url": url,
            "ok": False,
            "error": "",
            "modificado": "",
            "tamano": None,
            "tipo": "",
        }
        peticion = urllib.request.Request(
            url,
            method="HEAD",
            headers={
                "User-Agent": "SkateDS (comprobacion de reglamentos; contacto: albertruiz@gmail.com)",
                "Accept": "*/*",
            },
        )
        # context=_SSL = el contexto verificado de la app (certifi), el mismo
        # que ya usan el correo y las llamadas del orquestador. Sin él, urllib
        # se apoya en el del sistema: aquí fallaba con «certificate_verify
        # failed» en TODAS las fuentes y el aviso decía que faltaban los
        # certificados del equipo, cuando el problema era de la propia app.
        try:
            with urllib.request.urlopen(
                peticion,
                timeout=25,
                context=_SSL,
            ) as r:
                info["ok"] = True
                info["modificado"] = r.headers.get("Last-Modified", "")
                info["tipo"] = r.headers.get("Content-Type", "")
                largo = r.headers.get("Content-Length")
                info["tamano"] = int(largo) if largo and largo.isdigit() else None
        except urllib.error.HTTPError as e:
            # Algunos servidores no admiten HEAD: se reintenta con GET parcial.
            if e.code in (403, 405, 501):
                return self._mirar_fuente_get(url)
            info["error"] = self._error_legible("HTTP %d" % e.code)
        except Exception as e:
            info["error"] = self._error_legible(e)
        return info

    def _mirar_fuente_get(self, url):
        info = {
            "url": url,
            "ok": False,
            "error": "",
            "modificado": "",
            "tamano": None,
            "tipo": "",
        }
        peticion = urllib.request.Request(
            url,
            headers={
                "User-Agent": "SkateDS (comprobacion de reglamentos; contacto: albertruiz@gmail.com)",
                "Range": "bytes=0-1023",
            },
        )
        try:
            with urllib.request.urlopen(
                peticion,
                timeout=30,
                context=_SSL,
            ) as r:
                info["ok"] = True
                info["modificado"] = r.headers.get("Last-Modified", "")
                info["tipo"] = r.headers.get("Content-Type", "")
                largo = r.headers.get("Content-Range") or r.headers.get(
                    "Content-Length"
                )
                if largo and "/" in largo:
                    largo = largo.rsplit("/", 1)[-1]
                info["tamano"] = int(largo) if largo and largo.isdigit() else None
        except Exception as e:
            info["error"] = self._error_legible(e)
        return info

    def _api_admin_fuentes_guardar(self):
        """Recibe la lista de fuentes y devuelve si alguna ha cambiado."""
        if not self._requiere_admin():
            self._json({"ok": False, "error": _msg("solo_admin", self.headers)}, 403)
            return
        p = self._cuerpo()
        lista = p.get("fuentes") or []
        if not isinstance(lista, list) or not lista:
            self._json(
                {"ok": False, "error": _msg("ad_sin_fuentes", self.headers)}, 400
            )
            return
        if len(lista) > 60:
            lista = lista[:60]
        # Solo http/https: nada de file:// ni de otras cosas raras.
        urls = []
        for f in lista:
            if not isinstance(f, dict):
                continue
            u = str(f.get("url", "")).strip()
            if not u.lower().startswith(("http://", "https://")):
                continue
            urls.append(
                {
                    "url": u,
                    "titulo": str(f.get("titulo", ""))[:120],
                    "clave": str(f.get("clave", ""))[:40],
                }
            )

        ruta = os.path.join(DATOS, "fuentes_estado.json")
        try:
            with open(ruta, "r", encoding="utf-8") as f:
                antes = json.load(f)
        except Exception:
            antes = {}

        # En paralelo: son direcciones lentas y hay bastantes.
        with ThreadPoolExecutor(max_workers=6) as pool:
            resultados = list(pool.map(self._mirar_fuente, [f["url"] for f in urls]))

        ahora = time.time()
        cambios, fallidas = 0, 0
        for f, info in zip(urls, resultados):
            previo = antes.get(f["url"]) or {}
            # Cuándo se miró POR ÚLTIMA VEZ esta fuente: se guarda antes de
            # sobrescribirlo con la revisión de ahora, o el aviso diría
            # siempre «lo has mirado ahora mismo».
            visto_previo = previo.get("visto")
            if info["ok"]:
                fallo = False
                if (
                    previo.get("modificado")
                    and info["modificado"]
                    and previo["modificado"] != info["modificado"]
                ):
                    fallo = True
                if (
                    previo.get("tamano")
                    and info["tamano"]
                    and previo["tamano"] != info["tamano"]
                ):
                    fallo = True
                info["cambiado"] = fallo
                info["primera_vez"] = not previo
                if fallo:
                    cambios += 1
            else:
                info["cambiado"] = None
                info["primera_vez"] = False
                fallidas += 1
            info["titulo"] = f["titulo"]
            info["clave"] = f["clave"]
            info["visto"] = visto_previo or 0
            # Hora de ESTA consulta. Si algo ha cambiado, es la fecha y hora en
            # que se ha detectado; `visto` sigue siendo la revision anterior
            # (de cuando no se miraba), que es lo que mide la tabla (apartado 5).
            info["revisado"] = ahora
            if info.get("cambiado"):
                # Que dato de la CABECERA ha variado: fecha de modificacion
                # y/o tamano. Son metadata, y van aparte para no confundirlos
                # con un cambio del contenido, que solo puede confirmarlo una
                # persona abriendo el documento (apartado 5).
                campos = []
                if (
                    previo.get("modificado")
                    and info.get("modificado")
                    and previo["modificado"] != info["modificado"]
                ):
                    campos.append("modificado")
                if (
                    previo.get("tamano")
                    and info.get("tamano")
                    and previo["tamano"] != info["tamano"]
                ):
                    campos.append("tamano")
                info["cambio_campos"] = campos
            # Se guarda lo de ahora para comparar la proxima vez.
            antes[f["url"]] = {
                "modificado": info["modificado"],
                "tamano": info["tamano"],
                "visto": ahora,
            }

        try:
            with open(ruta, "w", encoding="utf-8") as f:
                json.dump(antes, f, ensure_ascii=False, indent=1)
        except Exception:
            pass

        self._json(
            {
                "ok": True,
                "cambios": cambios,
                "fallidas": fallidas,
                "revisadas": len(urls),
                "fuentes": resultados,
            }
        )

    # ---------- Recopilación de normativa ----------
    def _api_admin_normativa(self):
        if not self._requiere_admin():
            self._json({"ok": False, "error": _msg("solo_admin", self.headers)}, 403)
            return
        metodo = (self.headers.get("X-Metodo") or "").upper()
        if metodo == "PUT" and self._es_accion():
            # Un solo organismo, para no lanzar los 21 de golpe.
            p = self._cuerpo()
            org = str(p.get("organismo", "")).strip()
            ok, msg = lanzar_normativa(
                str(p.get("accion", "descubrir")), [org] if org else None
            )
            self._json({"ok": ok, "mensaje": msg})
            return
        if metodo == "POST" and self._es_accion():
            p = self._cuerpo()
            accion = str(p.get("accion", "descubrir"))
            if accion not in ("descubrir", "comprobar"):
                self._json(
                    {
                        "ok": False,
                        "error": _msg("admin_accion_no_valida", self.headers),
                    },
                    400,
                )
                return
            ok, msg = lanzar_normativa(accion, None)
            self._json({"ok": ok, "mensaje": msg})
            return
        self._json({"ok": True, **resumen_normativa()})

    def _api_admin_normativa_registro(self):
        """El registro entero, tal cual, para descargarlo y auditarlo fuera."""
        if not self._requiere_admin():
            self._json({"ok": False, "error": _msg("solo_admin", self.headers)}, 403)
            return
        try:
            with open(RUTA_REGISTRO, "r", encoding="utf-8") as f:
                reg = json.load(f)
        except Exception as e:
            self._json({"ok": False, "error": str(e)[:120]}, 404)
            return
        self._json(
            {"ok": True, "registro": reg},
            extra={
                "Content-Disposition": 'attachment; filename="registro_normativa.json"'
            },
        )

    # ---------- respuestas ----------
    def _json(self, obj, codigo=200, extra=None):
        datos = json.dumps(obj, ensure_ascii=False).encode("utf-8")
        self.send_response(codigo)
        if getattr(self, "_cookie_pendiente", None):
            self.send_header("Set-Cookie", self._cookie_pendiente)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(datos)))
        # Cache-Control lo pone `end_headers` en TODAS las respuestas: aquí
        # solo se acababa duplicando la cabecera, que es legal pero hace
        # imposible leer una traza sin preguntarse cuál de las dos manda.
        for k, v in (extra or {}).items():
            self.send_header(k, v)
        self.end_headers()
        self.wfile.write(datos)

    def _html(self, marca, codigo=200):
        datos = marca.encode("utf-8")
        self.send_response(codigo)
        self.send_header("Content-Type", "text/html; charset=utf-8")
        self.send_header("Content-Length", str(len(datos)))
        self.end_headers()
        self.wfile.write(datos)

    def _redirigir(self, destino="/"):
        self.send_response(303)
        self.send_header("Location", destino)
        self.send_header("Content-Length", "0")
        self.end_headers()

    def _cuerpo(self):
        # El cuerpo se lee UNA vez y se guarda: el repartidor de rutas necesita
        # mirar si trae datos (para no confundir una lectura con una acción) y
        # el manejador lo consume después. Leerlo dos veces colgaría la
        # petición.
        if getattr(self, "_cuerpo_cache", None) is not None:
            return self._cuerpo_cache
        try:
            largo = int(self.headers.get("Content-Length") or 0)
        except ValueError:
            largo = 0
        if largo <= 0 or largo > MAX_PROYECTO + 1024 * 1024:  # auditoría: 512 KB hacía imposible guardar proyectos >512 KB (MAX_PROYECTO=4 MB)
            self._cuerpo_cache = {}
            return self._cuerpo_cache
        crudo = self.rfile.read(largo).decode("utf-8", "replace")
        try:
            d = json.loads(crudo or "{}")
        except ValueError:
            d = {}
        self._cuerpo_cache = d if isinstance(d, dict) else {}
        return self._cuerpo_cache

    def _es_accion(self):
        """¿Trae esta petición los datos de una acción, o es solo una lectura?

        El panel anuncia el método lógico en la cabecera `X-Metodo`. Desde la
        v15.13.1 esa cabecera se manda en TODAS las llamadas, y las lecturas
        —cuerpo vacío— se anunciaban como acciones: el servidor intentaba
        crear/confirmar/guardar sin datos y contestaba «proveedor no
        reconocido» (Admin → accesos externos), y en el caso de las claves Pro
        **creaba una clave cada vez que se abría el panel**.

        La regla es una y sin excepciones por ruta ni por verbo: **una acción
        es una petición que trae un cuerpo con contenido**. Sin cuerpo, es
        lectura, venga como venga la cabecera.

        El cuerpo **no tiene por qué ser JSON**: el audio de `/api/audio` viaja
        binario. Exigir JSON aquí hacía que la subida se tomara por lectura —el
        audio se leía para «ver si traía datos», se descartaba, y el usuario se
        quedaba sin su copia en el servidor sin ningún mensaje—. Si trae bytes,
        trae datos.
        """
        tipo = (self.headers.get("Content-Type") or "").lower()
        if "json" in tipo:
            p = self._cuerpo()
            return isinstance(p, dict) and len(p) > 0
        # No es JSON. Si hay bytes en el cable, es una acción y no se tocan:
        # los leerá el manejador que sepa leerlos.
        try:
            largo = int(self.headers.get("Content-Length") or 0)
        except ValueError:
            largo = 0
        if largo > 0:
            return True
        # Sin Content-Length (pruebas, o peticiones ya resueltas): se mira el
        # cuerpo, que en ese caso no consume nada del socket.
        p = self._cuerpo()
        return isinstance(p, dict) and len(p) > 0

    # ---------- consulta de fuentes ----------
    @staticmethod
    def _decodificar(b, tipo):
        if "charset=" in (tipo or "").lower():
            m = re.search(r"charset=([\w-]+)", tipo, re.I)
            if m:
                try:
                    return b.decode(m.group(1))
                except (LookupError, UnicodeDecodeError):
                    pass
        for cod in ("utf-8", "latin-1"):
            try:
                return b.decode(cod)
            except UnicodeDecodeError:
                continue
        return b.decode("utf-8", "replace")

    @staticmethod
    def _host_permitido(url):
        h = (urllib.parse.urlparse(url or "").hostname or "").lower()
        return h in HOSTS_OK

    @staticmethod
    def _host_ia(url):
        h = (urllib.parse.urlparse(url or "").hostname or "").lower()
        if h in HOSTS_IA:
            return True
        # FreeLLMAPI es un router que puede vivir en cualquier máquina
        # siempre encendida, no solo en esta. El administrador lo autoriza al
        # configurar la URL (`ia.freellmapi_url`): esa configuración explícita
        # es la autorización, no una lista escrita en el código. La lista
        # cerrada sigue siendo la norma para todo lo demás.
        try:
            cfg = config_leer().get("ia") or {}
            puesto = str(cfg.get("freellmapi_url") or "").strip()
        except Exception:
            puesto = ""
        if puesto:
            hp = (urllib.parse.urlparse(puesto).hostname or "").lower()
            if hp and hp == h:
                return True
        return False

    @staticmethod
    def _host_biblioteca(url):
        h = (urllib.parse.urlparse(url or "").hostname or "").lower()
        return h in HOSTS_BIBLIOTECA

    def _es_host_permitido(self, host, hosts):
        """Verifica si host está en hosts o es subdominio de cualquiera."""
        if host in hosts:
            return True
        for permitido in hosts:
            if host.endswith("." + permitido):
                return True
        return False

    @staticmethod
    def _host_permitido_importador(url):
        """¿Está esta URL en `HOSTS_IMPORTAR`?

        La lista está en el código (ver la nota de la constante): quien llama
        no puede ampliarla. Además se rechazan SIEMPRE los nombres de la red
        interna, aunque alguno llegara a estar en la lista por error, porque
        eso convertiría el importador en una puerta a los servicios de la casa.
        """
        h = (urllib.parse.urlparse(url or "").hostname or "").lower()
        if not h:
            return False
        # Red interna: se rechaza siempre, antes de mirar la lista.
        if h in ("localhost", "127.0.0.1", "::1", "0.0.0.0") or h.endswith(".local"):
            return False
        # Direcciones IP literales: no hay ninguna en la lista, pero se
        # rechazan igual para que quede dicho y no dependa de la lista.
        if re.match(r"^\d{1,3}(\.\d{1,3}){3}$", h) or ":" in h:
            return False
        if h in HOSTS_IMPORTAR:
            pass
        # Los subdominios valen por el prefijo: m.youtube.com y music.youtube.com
        # entran sin escribir cada uno.
        elif not any(h.endswith("." + d) for d in HOSTS_IMPORTAR):
            return False
        # El nombre está en la lista; ahora se comprueba DÓNDE apunta.
        #
        # La lista sola no basta: un nombre público que resolviera a una
        # dirección de la red interna convertiría el importador en una puerta a
        # los servicios de la casa. La biblioteca ya se protegía de esto con
        # `_ip_privada` sobre el destino real; aquí no se hacía porque el motor
        # es yt-dlp, pero el nombre que se le entrega se resuelve igual.
        if _host_resuelve_a_red_interna(h):
            return False
        return True

    def _descargar(
        self,
        url,
        metodo="GET",
        datos=None,
        max_bytes=MAX_PAGINA,
        hosts=None,
        timeout=None,
        validar_redirecciones=False,
    ):
        """Descarga una URL.

        `hosts` es la lista de dominios permitidos. Si no se pasa, se usa la de
        las FUENTES OFICIALES, que es la de siempre.

        `timeout` es opcional: si no se pasa, son los `TIMEOUT` de siempre y no
        cambia nada. Solo lo sube la biblioteca, porque la vista de una carpeta
        de Drive se renderiza en el servidor de Google y puede tardar quince o
        veinte segundos en mandar sus cientos de hijos; con los doce por
        defecto se cortaba a mitad y la consulta volvía como un error.

        Existe el parámetro porque hay dos allowlist separadas y no se mezclan:
        la biblioteca necesita lo suyo (Google Drive, y el catálogo propio) y no
        tiene por qué ampliar la lista de fuentes oficiales, que está revisada
        una a una. Pasar el dominio aquí NO salta ninguna comprobación: la lista
        la elige el que llama y está escrita en el código, no la pide el
        cliente.
        """
        if not re.match(r"^https?://", url or ""):
            raise ValueError("solo se permite http/https")
        if hosts is None:
            permitido = self._host_permitido(url)
            # Para validar redirecciones hace falta el conjunto, no un sí/no.
            permitidos = set(HOSTS_OK)
        else:
            h = (urllib.parse.urlparse(url or "").hostname or "").lower()
            permitido = self._es_host_permitido(h, hosts)
            permitidos = set(hosts)
        if not permitido:
            raise ValueError(
                "dominio no permitido (solo fuentes oficiales): %s"
                % (urllib.parse.urlparse(url).hostname or "?")
            )
        cabeceras = {
            "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
            "AppleWebKit/537.36 (KHTML, like Gecko) "
            "Chrome/126.0 Safari/537.36",
            "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
            "Accept-Language": "es-ES,es;q=0.9,en;q=0.8",
        }
        cuerpo = None
        metodo = (metodo or "GET").upper()
        if metodo == "POST":
            if isinstance(datos, dict):
                cuerpo = urllib.parse.urlencode(datos).encode()
            else:
                cuerpo = str(datos or "").encode()
            cabeceras["Content-Type"] = "application/x-www-form-urlencoded"
        req = urllib.request.Request(url, data=cuerpo, headers=cabeceras, method=metodo)
        if validar_redirecciones:
            # Cada salto vuelve a pasar por la lista de destinos y por el
            # bloqueo de direcciones internas. Es lo que hace `_RedirAcotada`.
            opener = urllib.request.build_opener(
                urllib.request.HTTPSHandler(context=_SSL), _RedirAcotada(permitidos)
            )
            respuesta = opener.open(req, timeout=timeout or TIMEOUT)
        else:
            respuesta = urllib.request.urlopen(
                req,
                timeout=timeout or TIMEOUT,
                context=_SSL,
            )
        with respuesta as resp:
            b = resp.read(max_bytes + 1)
            if len(b) > max_bytes:
                raise ValueError("respuesta demasiado grande (>%d bytes)" % max_bytes)
            return resp.status, resp.headers.get("Content-Type", ""), b

    def _es_subdominio_permitido(self, host, hosts):
        """Verifica si host es un subdominio de algún host permitido."""
        if host in hosts:
            return True
        for permitido in hosts:
            if host.endswith("." + permitido):
                return True
        return False

    def _descargar_acotada(self, url, hosts, max_bytes, timeout=None, cookie_jar=None):
        """Como `_descargar`, pero cada salto de redirección se vuelve a validar.

        `_descargar` mira la lista de dominios UNA vez, en la URL de partida, y
        deja que `urllib` siga los «ve a otra parte» sin volver a mirar nada. Con
        el TEXTO de un catálogo eso ya era un problema; con AUDIO el servidor
        entrega esos bytes al navegador, de modo que el agujero tendría más
        consecuencias. Aquí cada salto se comprueba contra la misma lista de
        dominios y contra `_ip_privada`, y si el destino no vale se corta ahí.

        Se permiten subdominios de los dominios permitidos (p.ej. doc-*.docs.google.com
        es subdominio de docs.google.com), porque Google Drive redirige las descargas
        a subdominios como doc-*.docs.google.com o drive.usercontent.google.com.
        """
        if not re.match(r"^https?://", url or ""):
            raise ValueError("solo se permite http/https")
        destino = (urllib.parse.urlparse(url or "").hostname or "").lower()
        if not self._es_subdominio_permitido(destino, hosts) or _ip_privada(destino):
            raise ValueError("dominio no permitido para audio")
        cabeceras = {
            "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
            "AppleWebKit/537.36 (KHTML, like Gecko) "
            "Chrome/126.0 Safari/537.36",
            "Accept": "audio/mpeg,audio/*;q=0.9,*/*;q=0.8",
            "Accept-Language": "es-ES,es;q=0.9,en;q=0.8",
        }
        req = urllib.request.Request(url, headers=cabeceras, method="GET")
        # Usamos un CookieJar para manejar cookies de sesión (necesario para
        # la confirmación de descarga de Google Drive). Si no se provee uno,
        # se crea uno nuevo (compatibilidad hacia atrás).
        if cookie_jar is None:
            cookie_jar = http.cookiejar.CookieJar()
        opener = urllib.request.build_opener(
            urllib.request.HTTPSHandler(context=_SSL),
            _RedirAcotada(hosts),
            urllib.request.HTTPCookieProcessor(cookie_jar),
        )
        with opener.open(req, timeout=timeout or TIMEOUT) as resp:
            # Se pide un byte más que el tope. El `1` de más delata que el
            # archivo se pasa y se corta sin descargar ni un byte más.
            b = resp.read(max_bytes + 1)
            if len(b) > max_bytes:
                raise ValueError("audio demasiado grande (>%d bytes)" % max_bytes)
            return resp.status, resp.headers.get("Content-Type", ""), b, cookie_jar

    # ---------- APIs de acceso y roles ----------
    def _api_crear_acceso(self):
        if leer_acceso():
            self._json({"ok": False, "error": _msg("crear_ya", self.headers)}, 403)
            return
        p = self._cuerpo()
        usuario = str(p.get("usuario", "")).strip()[:40]
        clave = str(p.get("clave", ""))
        if not usuario or len(clave) < 8:
            self._json(
                {"ok": False, "error": _msg("login_crear_mal", self.headers)}, 400
            )
            return
        sal = secrets.token_hex(16)
        datos = {
            "usuario": usuario,
            "sal": sal,
            "hash": hash_clave(clave, sal),
            "creado": time.strftime("%Y-%m-%d"),
        }
        tmp = ARCHIVO_ACCESO + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(datos, f, ensure_ascii=False, indent=1)
        try:
            os.chmod(tmp, 0o600)
        except OSError:
            pass
        os.replace(tmp, ARCHIVO_ACCESO)
        # tras crear la cuenta, se inicia sesión admin automáticamente
        token = _nueva_sesion("admin", usuario)
        self._pon_cookie_sesion(token)
        self._json({"ok": True, "rol": "admin", "usuario": usuario})

    def _api_login(self):
        p0 = self._cuerpo()
        clave_bloqueo = "login:%s:%s" % (
            self._ip_cliente(),
            str(p0.get("usuario", "")).strip().lower()[:60],
        )
        if _bloqueado(clave_bloqueo):
            self._json(
                {"ok": False, "error": _msg("login_intentos", self.headers)}, 429
            )
            return
        p = self._cuerpo()
        usuario = str(p.get("usuario", "")).strip()
        clave = str(p.get("clave", ""))
        # migración en memoria si aún no existe usuarios.json
        usuarios_leer()
        u = usuario_por_nombre(usuario)
        por_correo = False
        if not u and "@" in usuario:
            # Cuentas creadas por correo que ya tienen contraseña (se la
            # ponen desde la pantalla de recuperación). Entran con su correo,
            # que es su nombre. No son una segunda cuenta: es la misma
            # cuenta con un método de acceso más.
            u = _free_por_email_con_clave(usuario)
            por_correo = u is not None
        if not u:
            # compatibilidad: el admin original (acceso.json)
            viejo = leer_acceso()
            if viejo and viejo["usuario"] == usuario:
                _anotar_fallo(clave_bloqueo)
                self._json(
                    {"ok": False, "error": _msg("login_clave_mal", self.headers)}, 401
                )
                return
            # Hash de relleno: sin él, un usuario inexistente respondía al
            # instante y uno real tardaba lo que tarda PBKDF2 — se podía
            # enumerar qué usuarios existen midiendo el tiempo.
            hash_clave(clave, "00" * 16)
            _anotar_fallo(clave_bloqueo)
            self._json(
                {"ok": False, "error": _msg("login_clave_mal", self.headers)}, 401
            )
            return
        ok = verificar_clave(clave, u["sal"], u["hash"])
        if not ok or u.get("estado") == "bloqueado":
            _anotar_fallo(clave_bloqueo)
            self._json(
                {"ok": False, "error": _msg("login_clave_mal", self.headers)}, 401
            )
            return
        _limpiar_fallos(clave_bloqueo)
        rol = u.get("rol", "free")
        if rol == "pro" and pro_vencido(
            {"pro_hasta": u.get("pro_hasta", u.get("pro_hasta_ts"))}
        ):
            rol = "free"  # el Pro caducó: pasa a prueba gratuita
        if por_correo:
            # Misma regla que la entrada por código: una prueba
            # caducada no entra (el trabajo seguiría bloqueado por
            # _bloqueado_por_prueba, pero aquí se dice de frente).
            _hasta = float(u.get("caduca_ts") or 0)
            if _hasta and time.time() >= _hasta:
                self._json(
                    {"ok": False, "error": _msg("login_free_caducada", self.headers)},
                    403,
                )
                return
        nombre = _free_email_normal(u.get("email")) if por_correo else u.get("usuario")
        token = _nueva_sesion(rol, nombre, u.get("id"))
        # Si el usuario no pide recordarla, la cookie se borra al cerrar el
        # navegador (Max-Age 0): la próxima vez habrá que entrar otra vez.
        recordar = p.get("recordar", True)
        self._pon_cookie_sesion(token, de_sesion=not recordar)
        self._json(
            {
                "ok": True,
                "usuario": nombre,
                "rol": rol,
                "por_correo": por_correo,
                "recordada": bool(recordar),
            }
        )

    def _ip_cliente(self):
        """IP observada por el servidor. Si hay proxy, la primera de XFF."""
        # Auditoría 2026-12-21: el primer valor de X-Forwarded-For lo puede
        # inventar el cliente (nginx AÑADE la IP real al final), así que
        # usarlo permitía falsificar la IP para saltarse límites por IP.
        # X-Real-IP lo escribe nginx con la IP real de la conexión.
        real = str(self.headers.get("X-Real-IP") or "").strip()
        if real:
            return real
        xff = self.headers.get("X-Forwarded-For")
        if xff:
            return xff.split(",")[-1].strip()
        try:
            return self.client_address[0]
        except Exception:
            return ""

    def _api_oidc_estado(self):
        """Estado público de los proveedores: qué se puede ofrecer y qué falta.

        Sin sesión a propósito: la pantalla de entrada lo consulta antes de
        enseñar los botones. Nunca incluye secretos.
        """
        self._json({"ok": True, "proveedores": oidc_estado_publico()})

    def _api_oidc_empezar(self, prov):
        """Manda al proveedor con state, nonce y PKCE.

        Si hay sesión, el acceso se VINCULA a esa cuenta; si no, se usará para
        entrar (buscando la cuenta por el `sub`, nunca por el correo).
        """
        cfg = oidc_privado(prov, self.headers)
        if not cfg:
            self._json(
                {"ok": False, "error": _msg("login_acceso_no", self.headers)}, 404
            )
            return
        estado = secrets.token_urlsafe(24)
        nonce = secrets.token_urlsafe(24)
        verificador = secrets.token_urlsafe(48)
        ses = self._sesion_actual() or {}
        with _OIDC_LOCK:
            OIDC_PENDIENTES[estado] = {
                "prov": prov,
                "nonce": nonce,
                "verificador": verificador,
                "expira": time.time() + OIDC_ESTADO_MINUTOS * 60,
                "vincula_a": ses.get("usuario_id"),
                # La sesión CONCRETA que empezó la operación. Guardar sólo la
                # cuenta no basta: si se cierra sesión y se entra con otra, el
                # callback seguiría vinculando a la cuenta original.
                "sesion_token": self._token_sesion() if ses.get("usuario_id") else None,
            }
        params = {
            "client_id": cfg["client_id"],
            "redirect_uri": cfg["redirect"],
            "response_type": "code",
            "scope": cfg["scope"],
            "state": estado,
            "nonce": nonce,
            "code_challenge": oidc_pkce(verificador),
            "code_challenge_method": "S256",
        }
        self._redirigir(cfg["auth"] + "?" + urllib.parse.urlencode(params))

    def _redirigir_error(self, mensaje):
        """Vuelve al inicio con un error en claro y sin vincular nada."""
        self._redirigir("/?oidc_error=" + urllib.parse.quote(mensaje[:120]))

    def _api_oidc_callback(self, prov):
        """Vuelta del proveedor: canjea el código y valida de verdad."""
        cfg = oidc_privado(prov, self.headers)
        if not cfg:
            self._redirigir("/?oidc_error=proveedor no disponible")
            return
        q = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
        if (q.get("error") or [""])[0]:
            # Cancelación o error del proveedor: se vuelve sin inventar nada.
            self._redirigir(
                "/?oidc_error=" + urllib.parse.quote((q.get("error") or [""])[0][:80])
            )
            return
        estado = (q.get("state") or [""])[0]
        with _OIDC_LOCK:
            pend = OIDC_PENDIENTES.pop(estado, None)
        if (
            not pend
            or pend.get("prov") != prov
            or float(pend.get("expira") or 0) < time.time()
        ):
            self._redirigir(
                "/?oidc_error=" + urllib.parse.quote("state no válido o caducado")
            )
            return
        codigo = (q.get("code") or [""])[0]
        if not codigo:
            self._redirigir("/?oidc_error=" + urllib.parse.quote("sin código"))
            return
        # Canje del código EN EL SERVIDOR, con el verificador PKCE.
        try:
            datos = urllib.parse.urlencode(
                {
                    "grant_type": "authorization_code",
                    "code": codigo,
                    "redirect_uri": cfg["redirect"],
                    "client_id": cfg["client_id"],
                    "client_secret": cfg["client_secret"],
                    "code_verifier": pend["verificador"],
                }
            ).encode("utf-8")
            pet = urllib.request.Request(
                cfg["token"],
                data=datos,
                headers={"Content-Type": "application/x-www-form-urlencoded"},
            )
            with urllib.request.urlopen(pet, timeout=20, context=_SSL) as r:
                tok = json.loads(r.read().decode("utf-8"))
        except Exception as e:
            self._redirigir(
                "/?oidc_error="
                + urllib.parse.quote(
                    "no se pudo canjear el código (%s)" % type(e).__name__
                )
            )
            return
        id_token = tok.get("id_token") or ""
        claims, error = oidc_id_token_valido(id_token, prov, cfg, pend["nonce"])
        if error:
            self._redirigir("/?oidc_error=" + urllib.parse.quote(error))
            return
        sub = str(claims.get("sub") or "")
        email = str(claims.get("email") or "").strip().lower()
        if not sub:
            self._redirigir(
                "/?oidc_error="
                + urllib.parse.quote("el proveedor no dio una identidad estable")
            )
            return
        lista = usuarios_leer()
        u = oidc_cuenta_por_sub(lista, prov, sub)

        # --- Vinculación a la cuenta de la sesión actual ---
        vincula_a = pend.get("vincula_a")
        if vincula_a:
            # Una vinculación es una operación de la sesión que la EMPEZÓ. Se
            # comprueba de verdad, no sólo el id de cuenta guardado en el
            # state: si en medio se cerró la sesión, se abrió otra, caducó o
            # la cuenta quedó bloqueada, NO se vincula nada.
            ses_ahora = self._sesion_actual() or {}
            if not ses_ahora:
                self._redirigir_error(
                    "has cerrado sesión; entra de nuevo para vincular"
                )
                return
            if self._token_sesion() != pend.get("sesion_token"):
                self._redirigir_error(
                    "la sesión cambió mientras tanto; vuelve a empezar la vinculación"
                )
                return
            if ses_ahora.get("usuario_id") != vincula_a:
                self._redirigir_error(
                    "la sesión no corresponde a la cuenta que empezó la vinculación"
                )
                return
            if ses_ahora.get("caduca") and float(ses_ahora["caduca"]) < time.time():
                self._redirigir_error("tu sesión ha caducado; entra de nuevo")
                return
            propia = next((x for x in lista if x.get("id") == vincula_a), None)
            if not propia:
                self._redirigir_error("tu cuenta ya no existe")
                return
            if propia.get("estado") == "bloqueado":
                self._redirigir_error("tu cuenta está bloqueada")
                return
            ajena = oidc_cuenta_por_sub(lista, prov, sub)
            if ajena and ajena.get("id") != propia.get("id"):
                self._redirigir(
                    "/?oidc_error="
                    + urllib.parse.quote(
                        "esa identidad ya está vinculada a otra cuenta"
                    )
                )
                return
            # Sólo se vincula si se puede demostrar: viene de una sesión
            # abierta, y el proveedor ha validado el id_token.
            propia.setdefault("oidc", {}).setdefault(prov, {})
            propia["oidc"][prov] = {"sub": sub, "email": email, "desde": time.time()}
            usuarios_guardar(lista)
            self._redirigir("/?oidc_ok=%s vinculado" % prov)
            return

        # --- Entrada: se busca por identidad, NUNCA por el correo ---
        if not u:
            u = {
                "id": "u_" + secrets.token_hex(8),
                "usuario": (prov + "_" + secrets.token_hex(4)),
                "email": email,
                "rol": "free",
                "estado": "activo",
                "sal": "",
                "hash": "",
                "creado": time.strftime("%Y-%m-%d"),
                "creado_ts": time.time(),
                "oidc": {prov: {"sub": sub, "email": email, "desde": time.time()}},
                "nota": "cuenta creada con " + OIDC_PROVEEDORES[prov]["nombre"],
            }
            lista.append(u)
            usuarios_guardar(lista)
        if u.get("estado") == "bloqueado":
            self._redirigir(
                "/?oidc_error=" + urllib.parse.quote("esta cuenta está bloqueada")
            )
            return
        # Se cierra cualquier sesión anterior de esta cuenta: así el cambio de
        # método de entrada no deja una sesión viva con el rol antiguo.
        _revocar_sesiones_de(u.get("id"))
        token = _nueva_sesion(u.get("rol", "free"), u.get("usuario", ""), u.get("id"))
        self._pon_cookie_sesion(token)
        self._redirigir("/?oidc_ok=%s" % prov)

    def _api_cuenta_metodos(self):
        """Métodos de acceso vinculados a la cuenta de la sesión."""
        ses = self._sesion_actual()
        if not ses:
            self._json({"ok": False, "error": _msg("sin_sesion", self.headers)}, 401)
            return
        u = next(
            (x for x in usuarios_leer() if x.get("id") == ses.get("usuario_id")), None
        )
        if not u:
            # Cuentas Free por correo: sus métodos están en su registro.
            self._json({"ok": True, "metodos": ["correo"], "cuenta": "prueba_correo"})
            return
        self._json(
            {
                "ok": True,
                "metodos": oidc_metodos(u),
                "cuenta": "usuarios",
                "correo": u.get("email", ""),
                "nombre": u.get("usuario", ""),
            }
        )

    def _api_cuenta_desvincular(self):
        """Quita un método, siempre que quede otro con el que poder entrar."""
        ses = self._sesion_actual()
        if not ses:
            self._json({"ok": False, "error": _msg("sin_sesion", self.headers)}, 401)
            return
        p = self._cuerpo()
        prov = str(p.get("proveedor") or "")
        # «usuario_clave» también se puede quitar (dejar la cuenta sólo con
        # proveedor externo), con la misma protección de que quede otro.
        if prov not in OIDC_PROVEEDORES and prov != "usuario_clave":
            self._json(
                {
                    "ok": False,
                    "error": _msg("cuenta_metodo_no_reconocido", self.headers),
                },
                400,
            )
            return
        lista = usuarios_leer()
        u = next((x for x in lista if x.get("id") == ses.get("usuario_id")), None)
        if not u:
            self._json(
                {"ok": False, "error": _msg("cuenta_no_encontrada", self.headers)}, 404
            )
            return
        quedan = [m for m in oidc_metodos(u) if m != prov]
        if not quedan:
            self._json(
                {"ok": False, "error": _msg("cuenta_ultimo_metodo", self.headers)}, 409
            )
            return
        if prov == "usuario_clave":
            u["sal"], u["hash"] = "", ""
        else:
            u.get("oidc", {}).pop(prov, None)
        usuarios_guardar(lista)
        self._json({"ok": True, "metodos": oidc_metodos(u)})

    def _api_acceso_recuperar(self):
        # Sin sesión a propósito: es justo lo que hace quien no puede entrar.
        p = self._cuerpo()
        res = acceso_recuperar(p.get("email"), cabeceras=self.headers)
        if not res.get("ok"):
            self._json(res, 429 if res.get("estado") == "limite" else 400)
            return
        # «origen» y «tiene_clave» los usa la pantalla para explicar qué
        # pasa con esta cuenta: creada por correo o con contraseña ya puesta.
        self._json(
            {
                "ok": True,
                "enviado": res.get("enviado", False),
                "detalle": res.get("detalle", ""),
                "origen": res.get("origen"),
                "tiene_clave": res.get("tiene_clave", False),
            }
        )

    def _api_acceso_restablecer(self):
        p = self._cuerpo()
        res = acceso_restablecer(
            p.get("email"),
            p.get("codigo"),
            p.get("clave"),
            cabeceras=self.headers,
        )
        if not res.get("ok"):
            self._json(res, 400)
            return
        self._json(
            {
                "ok": True,
                "usuario": res.get("usuario"),
                "origen": res.get("origen"),
                "sesiones_cerradas": res.get("sesiones_cerradas", 0),
            }
        )

    def _api_free_solicitar(self):
        p = self._cuerpo()
        email = str(p.get("email") or "")
        dispositivo = str(p.get("dispositivo") or "")
        res = free_solicitar(
            email,
            self._ip_cliente(),
            dispositivo,
            cabeceras=self.headers,
        )
        if not res.get("ok"):
            self._json(res, 400)
            return
        self._json(
            {
                "ok": True,
                "estado": res.get("estado"),
                "enviado": res.get("enviado"),
                "detalle": res.get("detalle", ""),
                "access_token": res.get("access_token", ""),
                "free": res.get("free"),
            }
        )

    def _api_free_verificar(self):
        p = self._cuerpo()
        # El código lo teclea la persona en la pantalla. NO se acepta ningún
        # token de la URL: el enlace por correo se retiró del flujo Free
        # precisamente para que el correo y la app dijeran lo mismo.
        res = free_verificar_codigo(
            p.get("email"),
            p.get("codigo"),
            self._ip_cliente(),
            p.get("dispositivo"),
            cabeceras=self.headers,
        )
        if not res.get("ok"):
            self._json(res, 400)
            return
        self._json(
            {
                "ok": True,
                "estado": res.get("estado"),
                "access_token": res.get("access_token", ""),
                "free": res.get("free"),
            }
        )

    def _api_entrar_free(self):
        p = self._cuerpo()
        # El usuario_id NUNCA es credencial: sólo se acepta un token de
        # acceso recién emitido tras verificar el correo o recuperar la cuenta
        # desde un dispositivo ya asociado.
        token_acceso = str(p.get("access_token") or p.get("token") or "").strip()
        dispositivo = str(p.get("dispositivo") or "").strip()
        d = _free_leer()
        u = _free_consumir_acceso(d, token_acceso)
        _free_guardar(d)
        if not u:
            self._json(
                {"ok": False, "error": _msg("login_free_token", self.headers)}, 403
            )
            return
        res = free_estado_para_sesion(
            u.get("id", ""),
            self._ip_cliente(),
            dispositivo,
            cabeceras=self.headers,
        )
        if not res.get("ok"):
            self._json(
                {
                    "ok": False,
                    "error": res.get("error", "prueba no disponible"),
                    "free": res.get("free"),
                },
                403,
            )
            return
        # El rol sale de la cuenta en el servidor, no de la pantalla: si el
        # administrador pasó esta cuenta a Pro (o la bloqueó), aquí se entera.
        rol_cuenta = u.get("rol", "free") or "free"
        if u.get("estado") == "bloqueado":
            self._json(
                {"ok": False, "error": _msg("login_bloqueada", self.headers)}, 403
            )
            return
        if rol_cuenta not in ("free", "pro", "admin"):
            rol_cuenta = "free"
        token = _nueva_sesion(rol_cuenta, "free_" + u.get("id", ""), u.get("id"))
        self._pon_cookie_sesion(token)
        self._json({"ok": True, "rol": rol_cuenta, "free": res.get("free")})

    def _api_entrar_pro(self):
        # Auditoría 2026-12-21: sin límite de intentos se podían probar
        # claves Pro sin fin. Mismo bloqueo que el login, por IP.
        clave_bloqueo = "pro:" + self._ip_cliente()
        if _bloqueado(clave_bloqueo):
            self._json(
                {"ok": False, "error": _msg("login_intentos", self.headers)}, 429
            )
            return
        p = self._cuerpo()
        if not clave_pro_valida(p.get("clave", "")):
            _anotar_fallo(clave_bloqueo)
            self._json({"ok": False, "error": _msg("login_pro_mal", self.headers)}, 401)
            return
        token = _nueva_sesion("pro")
        self._pon_cookie_sesion(token)
        self._json({"ok": True, "rol": "pro"})

    def _api_salir(self):
        crudo = self.headers.get("Cookie") or ""
        try:
            c = http.cookies.SimpleCookie()
            c.load(crudo)
            token = (c.get(COOKIE) or {}).value if c.get(COOKIE) else None
        except Exception:
            token = None
        if token:
            _borrar_sesion(token)
        self._pon_cookie_sesion("", expirar=True)
        self._json({"ok": True})

    def _api_rol(self):
        ses = self._sesion_actual()
        if not ses:
            self._json({"ok": False, "error": _msg("sin_sesion", self.headers)}, 401)
            return
        p = self._cuerpo()
        cfg = config_leer()
        dias = int(cfg.get("dias_prueba", 7) or 7)
        rol = ses["rol"]
        u = next(
            (x for x in usuarios_leer() if x.get("id") == ses.get("usuario_id")), None
        )
        if u and u.get("estado") == "bloqueado":
            self._json({"ok": False, "error": _msg("rol_bloqueado", self.headers)}, 403)
            return
        # Estado de la prueba: SOLO tiene sentido para Free.
        # Pro y Admin reciben exactamente esto y ningún dato de prueba. Antes
        # el valor por defecto era {"activo": True, ...} y sólo se sustituía
        # cuando el rol era "free", así que Pro y Admin contestaban con la
        # prueba activa: el navegador les mostraba «Prueba gratuita de 7
        # días» y, como no había fecha, con el punto solo («finalizará el .»).
        free = {"activo": False, "restante_s": 0, "dias": dias}
        if rol == "free" and ses.get("usuario_id"):
            # Cuenta Free identificada y verificada: el registro central manda.
            d = _free_leer()
            fu = d["usuarios"].get(ses.get("usuario_id"))
            if fu:
                fp = free_estado_publico(fu, dias)
                free = {
                    "activo": fp.get("activo"),
                    "restante_s": fp.get("restante_s", 0),
                    "dias": dias,
                    "inicio": fp.get("inicio"),
                    "caduca": fp.get("caduca"),
                    "estado": fp.get("estado"),
                }
            else:
                # Sin registro central se cuenta desde la creación de la
                # cuenta, igual que en la rama de abajo. Antes ponía siempre
                # «expirada», así que una cuenta Free recién creada entraba
                # ya caducada y con una fecha de caducidad en el futuro, que
                # es incoherente. Si no hay cuenta, no se inventa nada.
                creado = float(u.get("creado_ts") or 0) if u else 0.0
                if creado:
                    restante = max(0.0, creado + dias * 86400 - time.time())
                    free = {
                        "activo": restante > 0,
                        "restante_s": restante,
                        "dias": dias,
                        "inicio": creado,
                        "caduca": creado + dias * 86400,
                        "estado": "activa" if restante > 0 else "expirada",
                    }
                else:
                    free = {
                        "activo": False,
                        "restante_s": 0,
                        "dias": dias,
                        "estado": "expirada",
                    }
        elif rol == "free":
            if u:
                # usuario registrado: la cuenta atrás va desde su creación.
                # OJO: aquí NO se usa pro_vencido(), porque un usuario
                # gratuito no tiene pro_hasta (eso es solo de los Pro de
                # pago) y eso lo daba siempre por caducado nada más entrar.
                # La prueba está activa mientras queden días.
                creado = float(u.get("creado_ts") or time.time())
                restante = trial_restante(u, dias)
                free = {
                    "activo": restante > 0,
                    "restante_s": restante,
                    "dias": dias,
                    "inicio": creado,
                    "caduca": creado + dias * 86400,
                }
            else:
                # prueba anónima: el navegador envía cuándo empezó
                try:
                    inicio = float(p.get("free_inicio") or 0)
                except (TypeError, ValueError):
                    inicio = 0
                if not inicio:
                    inicio = time.time()
                restante = dias * 86400 - (time.time() - inicio)
                free = {
                    "activo": restante > 0,
                    "restante_s": max(0.0, restante),
                    "dias": dias,
                    "inicio": inicio,
                    "caduca": inicio + dias * 86400,
                }
        self._json(
            {
                "ok": True,
                "rol": rol,
                "admin": rol == "admin",
                "usuario": ses.get("usuario", ""),
                "email": (u.get("email") if u else "") or ses.get("email", ""),
                "registrado": bool(u),
                "pro_hasta": (u.get("pro_hasta") if u else None),
                "free": free,
                "config": {
                    "ia_proveedor_defecto": cfg.get("ia_proveedor_defecto"),
                    "ia_global_activa": cfg.get("ia_global_activa", True),
                    "dias_prueba": dias,
                    "texto_prueba_caducada": cfg.get("texto_prueba_caducada"),
                    "texto_ia_fallo": cfg.get("texto_ia_fallo"),
                    "pro_precio": cfg.get("pro_precio", ""),
                    "payment_link_pro": cfg.get("payment_link_pro", ""),
                },
                # Estado de la IA para ESTA sesión: lo usa la interfaz para
                # pintar el selector y los avisos. No es la comprobación de
                # seguridad (esa está en el servidor en cada petición), es
                # solo honestidad en pantalla.
                "ia": ia_estado_sesion(ses, cfg),
            }
        )

    def _api_cambiar_clave(self):
        ses = self._sesion_actual()
        if not ses or ses["rol"] != "admin":
            self._json({"ok": False, "error": _msg("sin_sesion", self.headers)}, 401)
            return
        p = self._cuerpo()
        datos = leer_acceso()
        if not datos or not verificar_clave(
            str(p.get("clave_actual", "")), datos["sal"], datos["hash"]
        ):
            self._json(
                {"ok": False, "error": _msg("clave_actual_mal", self.headers)}, 403
            )
            return
        nueva = str(p.get("clave_nueva", ""))
        if len(nueva) < 8:
            self._json(
                {"ok": False, "error": _msg("clave_nueva_corta", self.headers)}, 400
            )
            return
        sal = secrets.token_hex(16)
        datos["sal"], datos["hash"] = sal, hash_clave(nueva, sal)
        with open(ARCHIVO_ACCESO, "w", encoding="utf-8") as f:
            json.dump(datos, f, ensure_ascii=False, indent=1)
        self._json({"ok": True})

    # ---------- API de IA (failover + registro) ----------
    # Fuentes que _ia_una sabe llamar de verdad. OpenCode se queda
    # fuera a propósito: su catálogo se DESCUBRE con su cliente, pero
    # SkateDS no tiene vía de generación por él — probarlo marcaría sus
    # modelos «caídos» por una carencia nuestra, no suya.
    IA_FUENTES_GENERACION = (
        "groq",
        "vireonix",
        "freellmapi",
        "nvidia",
        "runcomputer",
        "freeinference",
    )

    def _ia_una(self, proveedor, prompt, contexto, modelo=None, funcion=""):
        """Una llamada a un proveedor. Devuelve {ok, texto, modelo, error}.

        `modelo` permite probar un modelo CONCRETO del catálogo (botón
        «Probar generación real mínima» del panel). Si no se da, cada
        fuente usa su modelo de siempre (GROQ_MODELO o «auto»).

        Cada fallo queda CLASIFICADO en el cortacircuito común (§8b): auth,
        cuota (con Retry-After), modelo retirado, servidor o red. Un éxito
        limpia la pausa de la fuente. Así una clave rechazada no se paga
        con un intento en cada llamada: la fuente descansa y se recupera
        sola cuando el administrador la arregla (o el proveedor vuelve)."""
        if proveedor == "groq":
            try:
                with open(ARCHIVO_IA_GROQ, "r", encoding="utf-8") as f:
                    clave = f.read().strip()
            except (OSError, ValueError):
                clave = ""
            if not clave:
                ia_anotar_fallo(
                    "groq", "auth", "no hay clave de Groq (falta ia_groq.key)"
                )
                return {
                    "ok": False,
                    "texto": "",
                    "modelo": "",
                    "error": _msg("ia_sin_groq", self.headers),
                    "parcial": False,
                }
            url = GROQ_URL
            cabeceras = {"Authorization": "Bearer " + clave}
            # allam-2-7b (SAE) rechaza max_tokens > 4096 (medido el
            # 18/12/2026: la prueba del panel se caía por esto). Para él,
            # 4096; para el resto, el límite de siempre.
            tope = 4096 if (modelo or GROQ_MODELO) == "allam-2-7b" else 12000
            cuerpo = {
                "model": modelo or GROQ_MODELO,
                "temperature": 0.1,
                "max_tokens": tope,
            }
        elif proveedor == "vireonix":
            url = VIREONIX_URL
            cabeceras = {}
            cuerpo = {
                "model": modelo or "auto",
                "temperature": 0.1,
                "max_tokens": 12000,
            }
        elif proveedor == "freellmapi":
            token = ia_freellmapi_token()
            if not token:
                ia_anotar_fallo(
                    "freellmapi",
                    "auth",
                    "no hay token de FreeLLMAPI (falta freellmapi.token)",
                )
                return {
                    "ok": False,
                    "texto": "",
                    "modelo": "",
                    "error": _msg("ia_no_hay_freellm", self.headers),
                    "parcial": False,
                }
            url = ia_freellmapi_base()
            cabeceras = {"Authorization": "Bearer " + token}
            # Modelo asignado desde «Gestión de IA» (Admin → FreeLLMAPI).
            # Si el administrador fijó uno para esta función, se respeta;
            # si no, se sigue usando el de siempre («auto»).
            if not modelo:
                modelo = ia_modelo_para(funcion or "general") or "auto"
            cuerpo = {"model": modelo, "temperature": 0.1, "max_tokens": 12000}
        elif proveedor == "nvidia":
            # Step 5 Preview (endpoint OpenAI-compatible). La clave se lee
            # en CADA llamada: sin reinicio ni reinicio de caché, y si el
            # administrador la borra la fuente queda fuera al momento.
            try:
                with open(ARCHIVO_IA_NVIDIA, "r", encoding="utf-8") as f:
                    clave = f.read().strip()
            except (OSError, ValueError):
                clave = ""
            if not clave:
                ia_anotar_fallo(
                    "nvidia", "auth", "no hay clave de NVIDIA (falta ia_nvidia.key)"
                )
                return {
                    "ok": False,
                    "texto": "",
                    "modelo": "",
                    "error": _msg("ia_no_hay_nvidia", self.headers),
                    "parcial": False,
                }
            url = NVIDIA_URL
            cabeceras = {"Authorization": "Bearer " + clave}
            cuerpo = {
                "model": modelo or NVIDIA_MODELO,
                "temperature": 0.1,
                "max_tokens": 12000,
            }
        elif proveedor == "runcomputer":
            # Runcomputer (v15.20.39): API OpenAI-compatible, modelos
            # GRATUITOS (coste 0 declarado por el proveedor). La clave se lee
            # en CADA llamada: sin reinicio, y si el administrador la borra la
            # fuente queda fuera al momento.
            clave = _clave_runcomputer()
            if not clave:
                ia_anotar_fallo(
                    "runcomputer",
                    "auth",
                    "no hay clave de Runcomputer (falta ia_runcomputer.key)",
                )
                return {
                    "ok": False,
                    "texto": "",
                    "modelo": "",
                    "error": _msg("ia_no_hay_runcomputer", self.headers),
                    "parcial": False,
                }
            url = RUNCOMPUTER_URL
            cabeceras = {"Authorization": "Bearer " + clave}
            cuerpo = {
                "model": modelo or RUNCOMPUTER_MODELO,
                "temperature": 0.1,
                "max_tokens": 12000,
            }
        elif proveedor == "freeinference":
            # FreeInference (v15.20.40): OpenAI-compatible. La clave se lee
            # en CADA llamada (sin reinicio) y el User-Agent va SIEMPRE como
            # el de un navegador: su Cloudflare responde 403/1010 al de
            # Python (medido el 11 dic 2026).
            clave = _clave_freeinference()
            if not clave:
                ia_anotar_fallo(
                    "freeinference",
                    "auth",
                    "no hay clave de FreeInference (falta ia_freeinference.key)",
                )
                return {
                    "ok": False,
                    "texto": "",
                    "modelo": "",
                    "error": _msg("ia_no_hay_freeinference", self.headers),
                    "parcial": False,
                }
            url = FREEINFERENCE_URL
            cabeceras = {
                "Authorization": "Bearer " + clave,
                "Content-Type": "application/json",
                "User-Agent": FREEINFERENCE_UA,
            }
            cuerpo = {
                "model": modelo or FREEINFERENCE_MODELO,
                "temperature": 0.1,
                "max_tokens": 12000,
            }
        else:
            return {
                "ok": False,
                "texto": "",
                "modelo": "",
                "error": _msg("ia_proveedor_mal", self.headers),
                "parcial": False,
            }
        if not self._host_ia(url):
            return {
                "ok": False,
                "texto": "",
                "modelo": "",
                "error": _msg("ia_dominio", self.headers),
                "parcial": False,
            }
        cabeceras["Content-Type"] = "application/json"
        cabeceras["Accept"] = "application/json"
        cabeceras["User-Agent"] = "SkateDS-IA/1.3"
        inicio_ia = time.time()
        mensajes = []
        if contexto:
            mensajes.append({"role": "system", "content": contexto})
        mensajes.append({"role": "user", "content": prompt})
        cuerpo["messages"] = mensajes
        try:
            req = urllib.request.Request(
                url,
                data=json.dumps(cuerpo).encode("utf-8"),
                headers=cabeceras,
                method="POST",
            )
            with urllib.request.urlopen(req, timeout=180, context=_SSL) as resp:
                datos = json.loads(resp.read().decode("utf-8"))
            elecciones = datos.get("choices") or []
            texto = (
                (elecciones[0].get("message") or {}).get("content")
                if elecciones
                else ""
            ) or ""
            if not texto.strip():
                ia_anotar_fallo(proveedor, "servidor", "respuesta vacía")
                return {
                    "ok": False,
                    "texto": "",
                    "modelo": datos.get("model", ""),
                    "error": _msg("ia_vacio", self.headers),
                    "parcial": False,
                    "duracion": round(time.time() - inicio_ia, 2),
                    "tokens": _tokens_de(datos),
                }
            # «length» = el proveedor cortó la respuesta por límite: sirve,
            # pero no está entera. El orquestador la guarda como parcial y
            # sigue con el siguiente candidato en vez de darla por buena.
            fin = (elecciones[0].get("finish_reason") or "") if elecciones else ""
            ia_anotar_ok(proveedor, round(time.time() - inicio_ia, 3))
            return {
                "ok": True,
                "texto": texto,
                "modelo": datos.get("model", ""),
                "error": "",
                "parcial": fin == "length",
                "duracion": round(time.time() - inicio_ia, 2),
                "tokens": _tokens_de(datos),
            }
        except urllib.error.HTTPError as e:
            # La clase depende de si el proveedor lleva credencial nuestra:
            # un 403 de Vireonix (que se llama sin clave) no es «auth».
            clase, motivo = ia_clasificar_http_proveedor(proveedor, e.code)
            retry = _retry_de(e)
            detalle = ""
            try:
                detalle = e.read().decode("utf-8", "replace")[:300]
            except Exception:
                detalle = str(e)
            ia_anotar_fallo(proveedor, clase, motivo, retry, detalle)
            return {
                "ok": False,
                "texto": "",
                "modelo": "",
                "error": _msg("ia_http", self.headers, e.code, detalle),
                "parcial": False,
                "duracion": round(time.time() - inicio_ia, 2),
            }
        except Exception as e:
            clase, motivo = "red", "sin respuesta del proveedor"
            ia_anotar_fallo(proveedor, clase, motivo, None, str(e)[:300])
            return {
                "ok": False,
                "texto": "",
                "modelo": "",
                "error": str(e)[:300],
                "parcial": False,
            }

    def _api_ia(self):
        # PUERTA ÚNICA de la IA (v15.10.1). Todo pasa por aquí: Validación,
        # Coreografía y Compositor. Las claves las paga y configura el
        # administrador, así que el acceso se decide en el SERVIDOR, en este
        # orden: sesión válida → interruptor global → permiso individual del
        # usuario → rol (sin cuenta identificada no hay a quién aplicar
        # límites) → límites de consumo → disponibilidad del proveedor.
        #
        # Desde la v15.10.1 la IA NO es solo del administrador: la usan los
        # usuarios autorizados. Lo de antes se sustituyó precisamente para que
        # un usuario normal pueda explicar su validación o pedir propuestas de
        # coreografía sin entrar con la cuenta del dueño.
        ses = self._sesion_actual()
        cfg = config_leer()
        p = self._cuerpo()
        prompt = str(p.get("prompt", "")).strip()
        proveedor_pedido = str(p.get("proveedor", "")).lower().strip()
        # El cliente puede mandar la tarea aparte o dentro del contexto
        # ({"tipo": "explicacion"}), que es como lo mandan las pantallas de
        # validación y de coreografía. El TEXTO del contexto se construye
        # igual que siempre, para no cambiar lo que se le cuenta al modelo.
        crudo = p.get("contexto", "")
        tarea = str(p.get("tarea", "") or "").strip().lower() or "general"
        if isinstance(crudo, dict) and not p.get("tarea"):
            tarea = str(crudo.get("tipo") or "").strip().lower() or tarea
        contexto = str(crudo or "").strip()
        funcion = {"explicacion": "validacion", "coreografia": "coreografia"}.get(
            tarea, tarea
        )
        _quien = ses or {}
        _uid = _quien.get("usuario_id") or ""
        _usu = _quien.get("usuario") or ""
        _rol = _quien.get("rol") or ""

        def _rechazar(codigo, detalle="", resultado="rechazado"):
            """Respuesta y registro cuando la puerta no se abre. El mensaje es
            el que ve el usuario; el detalle queda en el registro para que el
            administrador sepa el porqué exacto."""
            uso_registrar(
                "",
                "",
                False,
                "",
                len(prompt),
                usuario=_usu,
                usuario_id=_uid,
                rol=_rol,
                funcion=funcion,
                tarea=tarea,
                proveedor_pedido=proveedor_pedido,
                resultado=resultado,
                motivo=(codigo + (": " + detalle if detalle else "")),
                prompt=prompt,
            )
            self._json(
                {
                    "ok": False,
                    "error": IA_MENSAJES.get(codigo, "no permitido"),
                    "codigo": codigo,
                    "ia_bloqueada": True,
                    "detalle": detalle,
                },
                429 if codigo == "limite" else 403,
            )
            return

        if not prompt:
            self._json({"ok": False, "error": _msg("ia_sin_prompt", self.headers)}, 400)
            return

        # 1-4) sesión, interruptor global, permiso individual y rol
        ok, codigo, detalle = ia_acceso(ses, cfg)
        if not ok:
            return _rechazar(
                codigo, detalle, "bloqueado" if codigo == "bloqueado" else "rechazado"
            )
        es_admin = _rol == "admin"

        # Proveedor GLOBAL aplicado aquí: si el administrador eligió uno
        # concreto, es el que se usa, lo pida quien lo pida. Ningún módulo
        # puede salárselo por su cuenta.
        glob = str(cfg.get("ia_proveedor_defecto") or "auto").lower().strip()
        forzado = False
        if glob in ("", "auto"):
            proveedor = proveedor_pedido or "auto"
        elif glob == "ninguna":
            return _rechazar("desactivada", "proveedor global = ninguna")
        else:
            # Proveedor ELEGIDO por el administrador: se respeta caiga quien
            # caiga. Si falla, se dice y se registra; NO se cambia a otro a sus
            # espaldas.
            proveedor = glob
            forzado = True

        # 5) límites de consumo. El administrador queda fuera A PROPÓSITO: sus
        #    botones de prueba son de diagnóstico y bloquearle el panel le
        #    impediría arreglar lo que hay que arreglar.
        if not es_admin:
            ok, codigo, detalle = ia_limite_comprobar(_uid, cfg)
            if not ok:
                return _rechazar(codigo, detalle)
            # 6) abuso: picos y, si el administador lo activó, bloqueo de ESE
            #    usuario (nunca de la instalación entera)
            ia_revisar_abuso(_uid, cfg, ses)
            ia_limite_anotar(_uid)

        if proveedor in ("auto", "opencode", "freellmapi"):
            return self._ia_orquestado(
                proveedor, prompt, contexto, tarea, funcion=funcion, ses=ses
            )
        if proveedor not in (
            "groq",
            "vireonix",
            "nvidia",
            "runcomputer",
            "freeinference",
        ):
            self._json(
                {"ok": False, "error": _msg("ia_proveedor_desconocido", self.headers)},
                400,
            )
            return
        r = self._ia_una(proveedor, prompt, contexto, funcion=funcion)
        uso_registrar(
            proveedor,
            r["modelo"],
            r["ok"],
            r["error"],
            len(prompt),
            usuario=_usu,
            usuario_id=_uid,
            rol=_rol,
            funcion=funcion,
            tarea=tarea,
            proveedor_pedido=proveedor_pedido,
            duracion=r.get("duracion"),
            tokens=r.get("tokens"),
            resultado=(
                "parcial"
                if (r["ok"] and r.get("parcial"))
                else ("ok" if r["ok"] else "fallo")
            ),
            prompt=prompt,
        )
        if r["ok"]:
            self._json(
                {
                    "ok": True,
                    "texto": r["texto"],
                    "modelo": r["modelo"],
                    "proveedor": proveedor,
                    "ruta": ["%s · %s" % (proveedor, r["modelo"] or proveedor)],
                }
            )
            return
        if forzado:
            # El administrador eligió este proveedor para toda la app: si
            # falla, se informa del fallo y se registra. Cambiar a otro en
            # silencio sería decidir por él y dejarle un panel en verde que no
            # refleja lo que está pasando.
            self._json(
                {
                    "ok": False,
                    "error": orquestador_error_amable(),
                    "detalle": r.get("error", ""),
                    "proveedor": proveedor,
                    "ruta": [],
                    "forzado": True,
                    "completa": False,
                    "parcial": "",
                    "parcial_utilizable": False,
                    "hubo_cambio": False,
                },
                502,
            )
            return
        # Proveedor explícito NO significa «rendirse a la primera». Si la
        # fuente elegida falla y hay otras configuradas, el orquestador las
        # prueba y la respuesta dice qué motores se usaron. La fuente que acaba
        # de fallar se EXCLUYE: repetirla gastaría un intento idéntico sin
        # información nueva.
        return self._ia_orquestado(
            "auto",
            prompt,
            contexto,
            tarea,
            excluir=(proveedor,),
            funcion=funcion,
            ses=ses,
        )

    # ---------- §8: selección dinámica, cambio de fuente, estado ----------
    def _ia_candidato(self, c, prompt, contexto):
        """Llamada al candidato que haya tocado.

        OpenCode va por SU cliente oficial (aquí no hay credenciales
        suyas); Groq y Vireonix, por la llamada de siempre, que no se
        toca.
        """
        if c.get("fuente") == "opencode":
            return self._ia_opencode(c, prompt, contexto)
        return self._ia_una(
            c.get("fuente", ""),
            prompt,
            contexto,
            funcion=str(c.get("tarea") or ""),
        )

    # ==================================================================
    # IA EN TIEMPO REAL (Administración)
    # ==================================================================
    # Estados: operativa (verde), caida (rojo), pruebas (amarillo),
    # sinverificar (gris). Nunca se deducen solo de que la credencial
    # exista. Automático = comprobaciones GRATUITAS de catálogo. La
    # prueba de generación real es mínima (max_tokens 8) y SOLO si el
    # administrador la pide expresamente.
    # ==================================================================

    def ia_tiempo_cargar(self):
        try:
            with open(ARCHIVO_IA_TIEMPO, "r", encoding="utf-8") as f:
                d = json.loads(f.read() or "{}")
            if isinstance(d, dict) and isinstance(d.get("modelos"), dict):
                return d
        except (OSError, ValueError):
            pass
        return {"modelos": {}}

    def ia_tiempo_guardar(self, d):
        try:
            with open(ARCHIVO_IA_TIEMPO, "w", encoding="utf-8") as f:
                f.write(json.dumps(d, ensure_ascii=False, indent=1))
            try:
                os.chmod(ARCHIVO_IA_TIEMPO, 0o600)
            except OSError:
                pass
        except OSError:
            pass

    def ia_tiempo_primera_vez(self):
        """Primera fecha FIABLE por fuente, del registro de uso real
        (uso_ia.jsonl). Si no hay registro: «desconocido», nunca inventado."""
        out = {}
        try:
            with open(_d("uso_ia.jsonl"), "r", encoding="utf-8") as f:
                for linea in f:
                    try:
                        r = json.loads(linea)
                    except ValueError:
                        continue
                    prov = str(r.get("proveedor") or "")
                    ts = str(r.get("ts") or "")
                    if prov and ts:
                        cf = "fuente:" + prov
                        if cf not in out or ts < out[cf]:
                            out[cf] = ts
        except OSError:
            pass
        return out

    def ia_tiempo_registrar(self, modelos, fuente, modelo, estado, causa, capacidad):
        """Anota UNA comprobación conservando historial y fechas previas."""
        ahora = datetime.datetime.now().strftime("%Y-%m-%d %H:%M")
        clave = fuente + "::" + (modelo or "")
        m = modelos.get(clave) or {}
        previo = m.get("estado") or "sinverificar"
        m.update(
            {
                "fuente": fuente,
                "modelo": modelo or "",
                "capacidad": capacidad,
                "estado": estado,
                "causa": causa or "",
                "ultimaComprobacion": ahora,
            }
        )
        if not m.get("añadido"):
            m["añadido"] = ahora
            m["añadidoOrigen"] = "desconocido"
        if estado == "operativa" and previo != "operativa":
            m["funcionandoDesde"] = ahora
        if estado == "caida" and previo != "caida":
            m["caidaDesde"] = ahora
        # «funcionandoDesde» y «caidaDesde» se CONSERVAN al cambiar: son la
        # fecha demostrable del último periodo de cada tipo. Lo que marca el
        # periodo es el historial, que nunca se borra.
        if estado != previo:
            hist = m.get("historial") or []
            if hist and isinstance(hist[-1], dict) and not hist[-1].get("hasta"):
                hist[-1]["hasta"] = ahora
            hist.append(
                {"desde": ahora, "hasta": "", "estado": estado, "causa": causa or ""}
            )
            m["historial"] = hist[-50:]
        modelos[clave] = m
        return m

    def ia_tiempo_catalogo(self, forzar=False):
        """Comprobación GRATUITA de cada fuente (listar modelos).

        Con `forzar` se ignora la caché de descubrimiento (botón
        «Refrescar catálogos» del panel)."""
        resultados = []
        clave = ""
        try:
            with open(ARCHIVO_IA_GROQ, "r", encoding="utf-8") as f:
                clave = f.read().strip()
        except (OSError, ValueError):
            clave = ""
        if clave:
            try:
                peticion = urllib.request.Request(
                    "https://api.groq.com/openai/v1/models",
                    headers={
                        "Authorization": "Bearer " + clave,
                        "User-Agent": "SkateDS-IA/1.3",
                    },
                )
                with urllib.request.urlopen(
                    peticion,
                    timeout=15,
                    context=_SSL,
                ) as resp:
                    datos = json.loads(resp.read().decode("utf-8"))
                ids = sorted(
                    [str(x.get("id") or "") for x in (datos.get("data") or [])]
                )
                resultados.append(
                    {
                        "fuente": "groq",
                        "ok": True,
                        "modelos": ids,
                        "capacidades": {mid: ia_capacidad(mid) for mid in ids},
                        "detalle": _msg("log_cat", self.headers),
                    }
                )
            except urllib.error.HTTPError as e:
                resultados.append(
                    {
                        "fuente": "groq",
                        "ok": False,
                        "modelos": [],
                        "causa": "autenticación"
                        if e.code in (401, 403)
                        else "límites del servicio"
                        if e.code == 429
                        else "proveedor (HTTP %d)" % e.code,
                    }
                )
            except (urllib.error.URLError, socket.timeout, OSError):
                resultados.append(
                    {"fuente": "groq", "ok": False, "modelos": [], "causa": "conexión"}
                )
        else:
            resultados.append(
                {
                    "fuente": "groq",
                    "ok": False,
                    "modelos": [],
                    "causa": "sin credencial (falta ia_groq.key)",
                }
            )
        modelos_fla = ia_freellmapi_modelos()
        if modelos_fla:
            resultados.append(
                {
                    "fuente": "freellmapi",
                    "ok": True,
                    "modelos": modelos_fla,
                    "capacidades": {},
                    "detalle": _msg("log_cat_router", self.headers),
                }
            )
        else:
            ultimos, ts = ia_freellmapi_ultimos()
            resultados.append(
                {
                    "fuente": "freellmapi",
                    "ok": False,
                    "modelos": [],
                    "causa": ia_freellmapi_motivo(),
                    "ultimosBuenos": ultimos,
                    "desactualizadoDesde": ts,
                }
            )
        # OpenCode: los modelos que SU cliente expone ahora mismo (vía
        # oficial `opencode api GET /api/model`, con reserva en
        # `opencode models`). Sin cliente o sin respuesta: causa real y
        # el último catálogo bueno, marcado como desactualizado.
        oc = descubrir_opencode(forzar=forzar, cabeceras=self.headers)
        if oc.get("ok"):
            resultados.append(
                {
                    "fuente": "opencode",
                    "ok": True,
                    "modelos": oc.get("modelos") or [],
                    "capacidades": {},
                    "detalle": _msg("log_cat_opencode", self.headers),
                }
            )
        else:
            viejos = oc.get("ultimosBuenos") or []
            resultados.append(
                {
                    "fuente": "opencode",
                    "ok": False,
                    "modelos": [],
                    "causa": oc.get("error") or "sin catálogo de OpenCode",
                    "ultimosBuenos": viejos,
                    "desactualizadoDesde": oc.get("desactualizadoDesde"),
                }
            )
        # NVIDIA (Step 5 Preview): GET /v1/models con la clave, igual que
        # Groq. El servicio lista 84 modelos, pero para el panel solo
        # interesa el que SkateDS puede pedir de verdad: listarlos todos
        # saturaría la lista sin que nadie pueda elegirlos.
        clave_nv = ""
        try:
            with open(ARCHIVO_IA_NVIDIA, "r", encoding="utf-8") as f:
                clave_nv = f.read().strip()
        except (OSError, ValueError):
            clave_nv = ""
        if clave_nv:
            try:
                peticion = urllib.request.Request(
                    "https://integrate.api.nvidia.com/v1/models",
                    headers={
                        "Authorization": "Bearer " + clave_nv,
                        "User-Agent": "SkateDS-IA/1.3",
                    },
                )
                with urllib.request.urlopen(peticion, timeout=15, context=_SSL) as resp:
                    datos = json.loads(resp.read().decode("utf-8"))
                ids = sorted(
                    [str(x.get("id") or "") for x in (datos.get("data") or [])]
                )
                # Clave falsa → HTTP 200 con la lista vacía (comprobado).
                if not ids:
                    resultados.append(
                        {
                            "fuente": "nvidia",
                            "ok": False,
                            "modelos": [],
                            "causa": "autenticación (la "
                            "credencial no abre el "
                            "catálogo)",
                        }
                    )
                else:
                    muestra = [NVIDIA_MODELO] if NVIDIA_MODELO in ids else ids[:1]
                    resultados.append(
                        {
                            "fuente": "nvidia",
                            "ok": True,
                            "modelos": muestra,
                            "capacidades": {mid: ia_capacidad(mid) for mid in muestra},
                            "detalle": _msg(
                                "log_cat_ok", self.headers, len(ids), NVIDIA_MODELO
                            ),
                        }
                    )
            except urllib.error.HTTPError as e:
                resultados.append(
                    {
                        "fuente": "nvidia",
                        "ok": False,
                        "modelos": [],
                        "causa": "autenticación"
                        if e.code in (401, 403)
                        else "límites del servicio"
                        if e.code == 429
                        else "proveedor (HTTP %d)" % e.code,
                    }
                )
            except (urllib.error.URLError, socket.timeout, OSError):
                resultados.append(
                    {
                        "fuente": "nvidia",
                        "ok": False,
                        "modelos": [],
                        "causa": "conexión",
                    }
                )
        else:
            resultados.append(
                {
                    "fuente": "nvidia",
                    "ok": False,
                    "modelos": [],
                    "causa": "sin credencial (falta ia_nvidia.key)",
                }
            )
        # Runcomputer (v15.20.39): GET /v1/models con la clave, igual que
        # Groq y NVIDIA. Del catálogo entero (61 modelos en dic 2026) al
        # panel solo van los DOS gratuitos que SkateDS puede pedir: listar
        # los de pago ofrecería lo que el orquestador nunca va a usar.
        clave_rc = _clave_runcomputer()
        if clave_rc:
            try:
                peticion = urllib.request.Request(
                    "https://api.runcomputer.id/v1/models",
                    headers={
                        "Authorization": "Bearer " + clave_rc,
                        "Accept": "application/json",
                        "User-Agent": "SkateDS-IA/1.3",
                    },
                )
                with urllib.request.urlopen(peticion, timeout=15, context=_SSL) as resp:
                    datos = json.loads(resp.read().decode("utf-8"))
                ids = sorted(
                    [str(x.get("id") or "") for x in (datos.get("data") or [])]
                )
                if not ids:
                    resultados.append(
                        {
                            "fuente": "runcomputer",
                            "ok": False,
                            "modelos": [],
                            "causa": "autenticación (la "
                            "credencial no abre el "
                            "catálogo)",
                        }
                    )
                else:
                    muestra = [
                        m
                        for m in (RUNCOMPUTER_MODELO, RUNCOMPUTER_MODELO_LARGO)
                        if m in ids
                    ]
                    if not muestra:
                        resultados.append(
                            {
                                "fuente": "runcomputer",
                                "ok": False,
                                "modelos": [],
                                "causa": "los modelos gratuitos ya no "
                                "aparecen en el catálogo",
                            }
                        )
                    else:
                        resultados.append(
                            {
                                "fuente": "runcomputer",
                                "ok": True,
                                "modelos": muestra,
                                "capacidades": {
                                    mid: ia_capacidad(mid) for mid in muestra
                                },
                                "detalle": _msg(
                                    "log_cat_ok",
                                    self.headers,
                                    len(ids),
                                    muestra[0],
                                ),
                            }
                        )
            except urllib.error.HTTPError as e:
                resultados.append(
                    {
                        "fuente": "runcomputer",
                        "ok": False,
                        "modelos": [],
                        "causa": "autenticación"
                        if e.code in (401, 403)
                        else "límites del servicio"
                        if e.code == 429
                        else "proveedor (HTTP %d)" % e.code,
                    }
                )
            except (urllib.error.URLError, socket.timeout, OSError):
                resultados.append(
                    {
                        "fuente": "runcomputer",
                        "ok": False,
                        "modelos": [],
                        "causa": "conexión",
                    }
                )
        else:
            resultados.append(
                {
                    "fuente": "runcomputer",
                    "ok": False,
                    "modelos": [],
                    "causa": "sin credencial (falta ia_runcomputer.key)",
                }
            )
        # FreeInference (v15.20.40): GET /v1/models con clave y UA de
        # navegador. Del catálogo solo interesa el modelo que SkateDS usa.
        clave_fi = _clave_freeinference()
        if clave_fi:
            try:
                peticion = urllib.request.Request(
                    "https://freeinference.org/v1/models",
                    headers={
                        "Authorization": "Bearer " + clave_fi,
                        "Accept": "application/json",
                        "User-Agent": FREEINFERENCE_UA,
                    },
                )
                with urllib.request.urlopen(peticion, timeout=20, context=_SSL) as resp:
                    datos = json.loads(resp.read().decode("utf-8"))
                ids = sorted(
                    [str(x.get("id") or "") for x in (datos.get("data") or [])]
                )
                if not ids:
                    resultados.append(
                        {
                            "fuente": "freeinference",
                            "ok": False,
                            "modelos": [],
                            "causa": "autenticación (la credencial no abre "
                            "el catálogo)",
                        }
                    )
                elif FREEINFERENCE_MODELO not in ids:
                    resultados.append(
                        {
                            "fuente": "freeinference",
                            "ok": False,
                            "modelos": [],
                            "causa": "el modelo %s ya no aparece en el "
                            "catálogo" % FREEINFERENCE_MODELO,
                        }
                    )
                else:
                    resultados.append(
                        {
                            "fuente": "freeinference",
                            "ok": True,
                            "modelos": [FREEINFERENCE_MODELO],
                            "capacidades": {
                                FREEINFERENCE_MODELO: ia_capacidad(FREEINFERENCE_MODELO)
                            },
                            "detalle": _msg(
                                "log_cat_ok",
                                self.headers,
                                len(ids),
                                FREEINFERENCE_MODELO,
                            ),
                        }
                    )
            except urllib.error.HTTPError as e:
                resultados.append(
                    {
                        "fuente": "freeinference",
                        "ok": False,
                        "modelos": [],
                        "causa": "Cloudflare bloquea la petición (HTTP %d)" % e.code
                        if e.code in (403, 1010)
                        else "autenticación"
                        if e.code in (401, 403)
                        else "límites del servicio"
                        if e.code == 429
                        else "proveedor (HTTP %d)" % e.code,
                    }
                )
            except (urllib.error.URLError, socket.timeout, OSError):
                resultados.append(
                    {
                        "fuente": "freeinference",
                        "ok": False,
                        "modelos": [],
                        "causa": "conexión",
                    }
                )
        else:
            resultados.append(
                {
                    "fuente": "freeinference",
                    "ok": False,
                    "modelos": [],
                    "causa": "sin credencial (falta ia_freeinference.key)",
                }
            )
        resultados.append(
            {
                "fuente": "vireonix",
                "ok": None,
                "modelos": [],
                "causa": "sin catálogo público: requiere prueba de generación",
            }
        )
        return resultados

    def _api_admin_ia_tiempo(self):
        """GET /api/admin/ia/tiempo — estado VERIFICADO con fechas."""
        if not self._requiere_admin():
            self._json({"ok": False, "error": _msg("solo_admin", self.headers)}, 403)
            return
        datos = self.ia_tiempo_cargar()
        primera = self.ia_tiempo_primera_vez()
        modelos = datos.get("modelos") or {}
        for clave, m in list(modelos.items()):
            f = "fuente:" + str(m.get("fuente") or "")
            if not m.get("añadido"):
                m["añadido"] = primera.get(f, "")
                m["añadidoOrigen"] = "registro" if primera.get(f) else "desconocido"
            else:
                m["añadidoOrigen"] = "registro"
        datos["modelos"] = modelos
        datos["fuentesPrimerUso"] = {
            k: v for k, v in primera.items() if k.startswith("fuente:")
        }
        ultima_gen = ia_ultima_generacion()
        datos["ultimaGeneracion"] = ultima_gen
        for clave, m in list(modelos.items()):
            g = ultima_gen.get(str(m.get("fuente") or ""))
            if g and not m.get("ultimaGeneracionConocida"):
                m["ultimaGeneracionConocida"] = g
        datos["generado"] = datetime.datetime.now().strftime("%Y-%m-%d %H:%M")
        self.ia_tiempo_guardar(datos)
        self._json({"ok": True, "estado": datos})

    def _api_admin_ia_tiempo_comprobar(self):
        """POST /api/admin/ia/tiempo/comprobar — profundidad «catalogo»
        (gratuita, automática) o «generacion» (mínima, solo a petición)."""
        if not self._requiere_admin():
            self._json({"ok": False, "error": _msg("solo_admin", self.headers)}, 403)
            return
        p = self._cuerpo()
        profundidad = str(p.get("profundidad") or "catalogo").lower()
        fuente_pedida = str(p.get("fuente") or "").lower()
        datos = self.ia_tiempo_cargar()
        modelos = datos.get("modelos") or {}
        for r in self.ia_tiempo_catalogo(forzar=bool(p.get("forzar"))):
            fuente = r.get("fuente") or ""
            if fuente_pedida and fuente != fuente_pedida:
                continue
            if r.get("ok") is False:
                self.ia_tiempo_registrar(
                    modelos, fuente, "", "caida", r.get("causa") or "", "texto"
                )
                viejos = r.get("ultimosBuenos") or []
                desde = r.get("desactualizadoDesde") or ""
                if viejos:
                    causa_vieja = (
                        "catálogo desactualizado"
                        + (" desde " + desde if desde else "")
                        + "; sin respuesta ahora"
                    )
                    for x in viejos[:24]:
                        mid = x.get("modelo") if isinstance(x, dict) else x
                        prov = (x.get("proveedor") or "") if isinstance(x, dict) else ""
                        mid = (
                            (prov + "/" + mid) if prov and fuente == "opencode" else mid
                        )
                        if (
                            not mid
                            or modelos.get(fuente + "::" + mid, {}).get("estado")
                            == "operativa"
                        ):
                            continue
                        self.ia_tiempo_registrar(
                            modelos, fuente, mid, "sinverificar", causa_vieja, "texto"
                        )
            elif r.get("ok") is None:
                if not modelos.get(fuente + "::"):
                    self.ia_tiempo_registrar(
                        modelos,
                        fuente,
                        "",
                        "sinverificar",
                        r.get("causa") or "",
                        "texto",
                    )
            elif r.get("modelos"):
                caps = r.get("capacidades") or {}
                for x in r["modelos"][:24]:
                    # Groq da ids en texto; OpenCode da objetos con
                    # proveedor y modelo. Clave uniforme «modelo» o
                    # «proveedor/modelo» para no mezclar iguales de
                    # proveedores distintos.
                    if isinstance(x, dict):
                        mid = (
                            (
                                str(x.get("proveedor") or "")
                                + "/"
                                + str(x.get("modelo") or "")
                            )
                            if x.get("proveedor")
                            else str(x.get("modelo") or "")
                        )
                    else:
                        mid = str(x)
                    if not mid:
                        continue
                    # Si este modelo ya está VERIFICADO con generación real
                    # («operativa»), el catálogo no lo toca: antes el
                    # refresco lo rebajaba a «pruebas» sin mirar y los
                    # verdes desaparecían en cada actualización de 5 min
                    # (Albert, 18/12/2026: «todo verde dura ≤5 min»).
                    if (
                        modelos.get(fuente + "::" + mid, {}).get("estado")
                        == "operativa"
                    ):
                        continue
                    self.ia_tiempo_registrar(
                        modelos,
                        fuente,
                        mid,
                        "pruebas",
                        (r.get("detalle") or _msg("log_cat", self.headers))
                        + "; sin prueba de generación",
                        caps.get(mid, "texto"),
                    )
                # Con modelos concretos del catálogo ya en el panel, el
                # marcador genérico («fuente::» sin modelo) solo sería el
                # fantasma del último fallo (con la URL antigua): fuera.
                # Como con una generación verificada, si la fuente vuelve
                # a fallar se recrea solo.
                if modelos.get(fuente + "::"):
                    del modelos[fuente + "::"]
            else:
                self.ia_tiempo_registrar(
                    modelos,
                    fuente,
                    "",
                    "pruebas",
                    _msg("log_cat", self.headers),
                    "texto",
                )

        # ----- Prueba de generación REAL MÍNIMA -----
        # Tres alcances, siempre a petición expresa del administrador:
        #   a) fuente + modelo concretos (una llamada).
        #   b) fuente sin modelo: el modelo de siempre de esa fuente.
        #   c) profundidad «generacion_lote»: todos los modelos de TEXTO
        #      ya listados, UNA llamada por modelo, en serie (sin
        #      concurrencia), con tope de 12 — el panel pide confirmación
        #      mostrando cuántas llamadas van a hacerse.
        def registrar_generacion(fuente, modelo, r2):
            self.ia_tiempo_registrar(
                modelos,
                fuente,
                modelo,
                "operativa" if r2.get("ok") else "caida",
                "" if r2.get("ok") else (r2.get("error") or "sin respuesta"),
                "texto",
            )
            # Con un modelo concreto verificado, el marcador genérico de la
            # fuente («fuente::» sin modelo) sobra en el panel: fuera, sin
            # borrar nada de los demás.
            placeholder = fuente + "::"
            if (
                placeholder in modelos
                and modelos[placeholder].get("estado") != "operativa"
            ):
                modelos.pop(placeholder, None)

        if profundidad == "generacion_lote":
            destino = fuente_pedida or ""
            objetivos = []
            for clave, m in sorted(modelos.items()):
                fuente_m = str(m.get("fuente") or "")
                modelo_m = str(m.get("modelo") or "")
                if fuente_m not in self.IA_FUENTES_GENERACION:
                    continue
                if not modelo_m or m.get("estado") == "caida":
                    continue
                if destino and fuente_m != destino:
                    continue
                if (m.get("capacidad") or "texto") == "texto":
                    objetivos.append((fuente_m, modelo_m))
                if len(objetivos) >= 12:
                    break
            for fuente_m, modelo_m in objetivos:
                r2 = self._ia_una(fuente_m, "Responde solo: OK", "", modelo=modelo_m)
                registrar_generacion(fuente_m, modelo_m, r2)
        elif profundidad == "generacion" and fuente_pedida:
            if fuente_pedida not in self.IA_FUENTES_GENERACION:
                self.ia_tiempo_registrar(
                    modelos,
                    fuente_pedida,
                    str(p.get("modelo") or ""),
                    "sinverificar",
                    "sin vía de generación en SkateDS: solo catálogo",
                    "texto",
                )
                datos["modelos"] = modelos
                datos["generado"] = datetime.datetime.now().strftime("%Y-%m-%d %H:%M")
                self.ia_tiempo_guardar(datos)
                self._json({"ok": True, "estado": datos})
                return
            modelo_ped = str(p.get("modelo") or "").strip()
            if not modelo_ped:
                modelo_ped = (
                    GROQ_MODELO
                    if fuente_pedida == "groq"
                    else NVIDIA_MODELO
                    if fuente_pedida == "nvidia"
                    else "auto"
                )
            r2 = self._ia_una(fuente_pedida, "Responde solo: OK", "", modelo=modelo_ped)
            registrar_generacion(fuente_pedida, modelo_ped, r2)
        datos["modelos"] = modelos
        datos["generado"] = datetime.datetime.now().strftime("%Y-%m-%d %H:%M")
        self.ia_tiempo_guardar(datos)
        self._json({"ok": True, "estado": datos})

    # ---------- IA: control global, permisos, historial y alertas ----------
    # Un solo bloque de administración para TODA la IA: interruptor general,
    # proveedor global, límites, quién puede usarla, qué se ha pedido y qué
    # avisos hay. Nada de esto se decide en el navegador.
    _IA_CONTROL_CLAVES = (
        "ia_global_activa",
        "ia_proveedor_defecto",
        "ia_limite_min",
        "ia_limite_hora",
        "ia_limite_dia",
        "ia_limite_tokens_dia",
        "ia_alerta_pico",
        "ia_bloqueo_auto",
        "ia_registro_contenido",
        "ia_retencion_dias",
    )

    # ==================================================================
    # GESTIÓN DE IA — administración del FreeLLMAPI propio (v15.16.0)
    #
    # Todo pasa por la API de administración que el propio router expone;
    # nada se simula y nada se guarda en ficheros internos del router. Las
    # credenciales de administración viven en `datos/flm_admin.json` (0600,
    # de SkateDS) y las API Keys de los proveedores NUNCA vuelven al
    # navegador ni a los registros.
    # ==================================================================
    def _flm(self):
        try:
            import flm_admin

            return flm_admin.AdminFLM()
        except Exception as e:
            return None

    def _api_admin_flm_estado(self):
        """GET /api/admin/flm/estado — estado REAL del router y de la gestión."""
        if not self._requiere_admin():
            self._json({"ok": False, "error": _msg("solo_admin", self.headers)}, 403)
            return
        flm = self._flm()
        if flm is None:
            self._json(
                {
                    "ok": False,
                    "error": _msg("admin_gestion_no_disponible", self.headers),
                },
                500,
            )
            return
        self._json(flm.estado())

    def _api_admin_flm_proveedores(self):
        """GET /api/admin/flm/proveedores — proveedores del router propio."""
        if not self._requiere_admin():
            self._json({"ok": False, "error": _msg("solo_admin", self.headers)}, 403)
            return
        flm = self._flm()
        if flm is None:
            self._json(
                {
                    "ok": False,
                    "error": _msg("admin_gestion_no_disponible", self.headers),
                },
                500,
            )
            return
        self._json(flm.proveedores())

    def _api_admin_flm_modelos(self):
        """GET /api/admin/flm/modelos — catálogo gestionado (sin claves)."""
        if not self._requiere_admin():
            self._json({"ok": False, "error": _msg("solo_admin", self.headers)}, 403)
            return
        flm = self._flm()
        if flm is None:
            self._json(
                {
                    "ok": False,
                    "error": _msg("admin_gestion_no_disponible", self.headers),
                },
                500,
            )
            return
        self._json(flm.modelos())

    def _api_admin_flm_credenciales(self):
        """POST /api/admin/flm/credenciales — guarda usuario/contraseña (0600)."""
        if not self._requiere_admin():
            self._json({"ok": False, "error": _msg("solo_admin", self.headers)}, 403)
            return
        p = self._cuerpo()
        flm = self._flm()
        if flm is None:
            self._json(
                {
                    "ok": False,
                    "error": _msg("admin_gestion_no_disponible", self.headers),
                },
                500,
            )
            return
        r = flm.credenciales_guardar(p.get("email"), p.get("password"))
        if r.get("ok"):
            ia_admin_log(
                "flm_admin_credenciales",
                "gestión de FreeLLMAPI",
                (self._sesion_actual() or {}).get("usuario", "admin"),
            )
        self._json(r)

    def _api_admin_flm_clave(self):
        """POST /api/admin/flm/clave — alta de API Key de un proveedor."""
        if not self._requiere_admin():
            self._json({"ok": False, "error": _msg("solo_admin", self.headers)}, 403)
            return
        p = self._cuerpo()
        flm = self._flm()
        if flm is None:
            self._json(
                {
                    "ok": False,
                    "error": _msg("admin_gestion_no_disponible", self.headers),
                },
                500,
            )
            return
        r = flm.alta_clave(p.get("platform"), p.get("key"), p.get("label", ""))
        if r.get("ok"):
            ia_admin_log(
                "flm_clave_alta",
                "proveedor %s" % str(p.get("platform"))[:40],
                (self._sesion_actual() or {}).get("usuario", "admin"),
            )
        self._json(r)

    def _api_admin_flm_clave_editar(self):
        """POST /api/admin/flm/clave/editar — edita o desactiva una clave."""
        if not self._requiere_admin():
            self._json({"ok": False, "error": _msg("solo_admin", self.headers)}, 403)
            return
        p = self._cuerpo()
        flm = self._flm()
        if flm is None:
            self._json(
                {
                    "ok": False,
                    "error": _msg("admin_gestion_no_disponible", self.headers),
                },
                500,
            )
            return
        r = flm.editar_clave(
            p.get("id"),
            enabled=p.get("enabled"),
            label=p.get("label"),
            key=p.get("key"),
        )
        self._json(r)

    def _api_admin_flm_clave_baja(self):
        """POST /api/admin/flm/clave/baja — elimina una clave del router."""
        if not self._requiere_admin():
            self._json({"ok": False, "error": _msg("solo_admin", self.headers)}, 403)
            return
        p = self._cuerpo()
        flm = self._flm()
        if flm is None:
            self._json(
                {
                    "ok": False,
                    "error": _msg("admin_gestion_no_disponible", self.headers),
                },
                500,
            )
            return
        r = flm.baja_clave(p.get("id"))
        if r.get("ok"):
            ia_admin_log(
                "flm_clave_baja",
                "clave %s" % str(p.get("id"))[:20],
                (self._sesion_actual() or {}).get("usuario", "admin"),
            )
        self._json(r)

    def _api_admin_flm_modelo(self):
        """POST /api/admin/flm/modelo — alta manual de un modelo."""
        if not self._requiere_admin():
            self._json({"ok": False, "error": _msg("solo_admin", self.headers)}, 403)
            return
        p = self._cuerpo()
        flm = self._flm()
        if flm is None:
            self._json(
                {
                    "ok": False,
                    "error": _msg("admin_gestion_no_disponible", self.headers),
                },
                500,
            )
            return
        r = flm.alta_modelo(
            p.get("platform"),
            p.get("modelId"),
            p.get("displayName", ""),
            contextWindow=p.get("contextWindow"),
            supportsTools=p.get("supportsTools"),
        )
        self._json(r)

    def _api_admin_flm_modelo_editar(self):
        """POST /api/admin/flm/modelo/editar — activa/desactiva un modelo."""
        if not self._requiere_admin():
            self._json({"ok": False, "error": _msg("solo_admin", self.headers)}, 403)
            return
        p = self._cuerpo()
        flm = self._flm()
        if flm is None:
            self._json(
                {
                    "ok": False,
                    "error": _msg("admin_gestion_no_disponible", self.headers),
                },
                500,
            )
            return
        self._json(
            flm.editar_modelo(
                p.get("id"), enabled=p.get("enabled"), priority=p.get("priority")
            )
        )

    def _api_admin_flm_modelo_probar(self):
        """POST /api/admin/flm/modelo/probar — prueba REAL de un modelo."""
        if not self._requiere_admin():
            self._json({"ok": False, "error": _msg("solo_admin", self.headers)}, 403)
            return
        p = self._cuerpo()
        flm = self._flm()
        if flm is None:
            self._json(
                {
                    "ok": False,
                    "error": _msg("admin_gestion_no_disponible", self.headers),
                },
                500,
            )
            return
        r = flm.probar_modelo(p.get("id"))
        # El resultado REAL queda registrado en ia_tiempo_real: la sección
        # «IA en tiempo real» y la prueba general leen de ahí, no de un
        # sitio distinto por modelo.
        try:
            if r.get("ok"):
                self.ia_tiempo_registrar(
                    self.ia_tiempo_cargar()["modelos"],
                    "freellmapi",
                    str((r.get("resultado") or {}).get("model") or p.get("id")),
                    "operativa",
                    "prueba de modelo correcta",
                    "texto",
                )
                self.ia_tiempo_guardar(self.ia_tiempo_cargar())
        except Exception:
            pass
        self._json(r)

    def _api_admin_flm_claves(self):
        """GET /api/admin/flm/claves — estado REAL de proveedores y claves.

        Salud del router (status, última comprobación y motivo del fallo),
        traducida a VERDE / AMARILLO / ROJO. Una clave guardada NO se pinta
        como válida: hace falta que el router la haya visto funcionar.
        """
        if not self._requiere_admin():
            self._json({"ok": False, "error": _msg("solo_admin", self.headers)}, 403)
            return
        flm = self._flm()
        if flm is None:
            self._json(
                {
                    "ok": False,
                    "error": _msg("admin_gestion_no_disponible", self.headers),
                },
                500,
            )
            return
        self._json(flm.proveedores_estado())

    def _api_admin_flm_prueba_iniciar(self):
        """POST /api/admin/flm/prueba/iniciar — prueba general de modelos.

        Lanza la comprobación real de todos los modelos activos (o de un
        proveedor) en un hilo, con concurrencia limitada: el panel sigue
        respondiendo y el progreso se consulta en
        /api/admin/flm/prueba/estado. Nada de cientos de peticiones a la vez.
        """
        global _FLM_PRUEBA
        if not self._requiere_admin():
            self._json({"ok": False, "error": _msg("solo_admin", self.headers)}, 403)
            return
        if _FLM_PRUEBA.get("en_curso"):
            self._json(
                {
                    "ok": False,
                    "error": _msg("flm_prueba_en_curso", self.headers),
                    "estado": _flm_prueba_resumen(),
                }
            )
            return
        p = self._cuerpo() or {}
        flm = self._flm()
        if flm is None:
            self._json(
                {
                    "ok": False,
                    "error": _msg("admin_gestion_no_disponible", self.headers),
                },
                500,
            )
            return
        solo = p.get("proveedor") or None
        _FLM_PRUEBA = {
            "en_curso": True,
            "hechos": 0,
            "total": 0,
            "correctos": 0,
            "fallos": 0,
            "empezado": _ahora_str(),
            "proveedor": solo,
        }

        def _tarea():
            global _FLM_PRUEBA
            try:
                # Contevo previo para poder informar del avance real.
                mods = flm.modelos()
                total = len(
                    [
                        m
                        for m in (mods.get("modelos") or [])
                        if m.get("enabled") and (not solo or m.get("platform") == solo)
                    ]
                )
                _FLM_PRUEBA["total"] = total
                r = (
                    flm.probar_modelos(solo_proveedor=solo, concurrencia=3)
                    if hasattr(flm, "probar_modelos")
                    else {"ok": False, "error": _msg("flm_sin_prueba", self.headers)}
                )
                _FLM_PRUEBA.update(
                    {
                        "en_curso": False,
                        "hechos": r.get("total", 0),
                        "correctos": r.get("correctos", 0),
                        "fallos": r.get("fallos", 0),
                        "error": r.get("error", ""),
                    }
                )
                # Cada resultado real se guarda: parcial o completo.
                try:
                    _flm_prueba_guardar(_FLM_PRUEBA)
                except Exception:
                    pass
                # Los modelos buenos pasan a «operativa» en IA en tiempo real.
                try:
                    d = self.ia_tiempo_cargar()
                    for res in r.get("resultados") or []:
                        if res.get("ok"):
                            self.ia_tiempo_registrar(
                                d["modelos"],
                                "freellmapi",
                                str(res.get("modelId") or ""),
                                "operativa",
                                "prueba general correcta",
                                "texto",
                            )
                    self.ia_tiempo_guardar(d)
                except Exception:
                    pass
            except Exception as e:
                _FLM_PRUEBA.update({"en_curso": False, "error": str(e)[:120]})
                try:
                    _flm_prueba_guardar(_FLM_PRUEBA)
                except Exception:
                    pass

        threading.Thread(target=_tarea, daemon=True).start()
        ia_admin_log(
            "flm_prueba_general",
            "proveedor %s" % (solo or "todos"),
            (self._sesion_actual() or {}).get("usuario", "admin"),
        )
        self._json({"ok": True, "empezado": True, "estado": _flm_prueba_resumen()})

    def _api_admin_flm_prueba_estado(self):
        """GET /api/admin/flm/prueba/estado — progreso y último resultado."""
        global _FLM_PRUEBA
        if not self._requiere_admin():
            self._json({"ok": False, "error": _msg("solo_admin", self.headers)}, 403)
            return
        self._json(_flm_prueba_resumen())

    def _api_admin_flm_modelo_baja(self):
        """POST /api/admin/flm/modelo/baja — elimina un modelo del router."""
        if not self._requiere_admin():
            self._json({"ok": False, "error": _msg("solo_admin", self.headers)}, 403)
            return
        p = self._cuerpo()
        flm = self._flm()
        if flm is None:
            self._json(
                {
                    "ok": False,
                    "error": _msg("admin_gestion_no_disponible", self.headers),
                },
                500,
            )
            return
        self._json(flm.baja_modelo(p.get("id")))

    def _api_admin_flm_asignar(self):
        """GET/POST /api/admin/flm/asignar — qué modelo usa cada función.

        La asignación se guarda en la configuración de SkateDS
        (`ia.flm_modelos`), no en el router: así cada aplicación elige las
        suyas sin afectar a las demás.
        """
        if not self._requiere_admin():
            self._json({"ok": False, "error": _msg("solo_admin", self.headers)}, 403)
            return
        cfg = config_leer()
        if self.command == "POST":
            p = self._cuerpo()
            funcion = str(p.get("funcion") or "").strip()[:40]
            modelo = str(p.get("modelo") or "").strip()[:120]
            if not funcion:
                self._json(
                    {"ok": False, "error": _msg("ad_sin_funcion", self.headers)}, 400
                )
                return
            asign = cfg.get("ia") or {}
            mapa = dict(asign.get("flm_modelos") or {})
            if modelo:
                mapa[funcion] = modelo
            else:
                mapa.pop(funcion, None)
            asign["flm_modelos"] = mapa
            cfg["ia"] = asign
            try:
                with open(_d("config.json"), "w", encoding="utf-8") as f:
                    json.dump(cfg, f, ensure_ascii=False, indent=1)
            except Exception as e:
                self._json(
                    {"ok": False, "error": _msg("ad_no_guardar", self.headers) % e}, 500
                )
                return
            ia_admin_log(
                "flm_asignar",
                "%s → %s" % (funcion, modelo or "(auto)"),
                (self._sesion_actual() or {}).get("usuario", "admin"),
            )
            self._json({"ok": True, "asignacion": mapa})
            return
        self._json(
            {"ok": True, "asignacion": (cfg.get("ia") or {}).get("flm_modelos") or {}}
        )

    def _api_admin_ia_control(self):
        """Lee (GET) o guarda (POST) el control global de la IA.

        Solo administrador. Cada cambio queda en el registro administrativo con
        su autor, para poder saber quién apagó la IA y cuándo."""
        if not self._requiere_admin():
            self._json({"ok": False, "error": _msg("solo_admin", self.headers)}, 403)
            return
        ses = self._sesion_actual() or {}
        admin = ses.get("usuario", "admin")
        cfg = config_leer()
        if self.command == "POST":
            p = self._cuerpo()
            cambios = {}
            for k in self._IA_CONTROL_CLAVES:
                if k not in p:
                    continue
                v = p.get(k)
                if k == "ia_proveedor_defecto":
                    v = str(v or "auto").lower().strip()
                    if v not in (
                        "auto",
                        "groq",
                        "vireonix",
                        "freellmapi",
                        "nvidia",
                        "runcomputer",
                        "freeinference",
                        "opencode",
                        "ninguna",
                    ):
                        v = "auto"
                elif k in (
                    "ia_bloqueo_auto",
                    "ia_global_activa",
                    "ia_registro_contenido",
                ):
                    v = bool(v)
                else:
                    try:
                        v = max(0, int(float(v)))
                    except (TypeError, ValueError):
                        continue
                cambios[k] = v
            if cambios:
                config_guardar(cambios)
                ia_admin_log(
                    "ia_control", json.dumps(cambios, ensure_ascii=False), admin
                )
                cfg = config_leer()
        estado = {k: cfg.get(k) for k in self._IA_CONTROL_CLAVES}
        estado["proveedores"] = [
            "auto",
            "groq",
            "vireonix",
            "freellmapi",
            "nvidia",
            "runcomputer",
            "freeinference",
            "ninguna",
        ]
        self._json({"ok": True, "control": estado})

    def _api_admin_ia_usuarios(self):
        """La lista de usuarios con su permiso de IA, para poder entrar en
        la ficha de cualquiera y permitir o bloquear el uso.

        Une las cuentas registradas, las de correo (prueba gratuita) y los
        permisos guardados en ia_usuarios.json. Solo administrador."""
        if not self._requiere_admin():
            self._json({"ok": False, "error": _msg("solo_admin", self.headers)}, 403)
            return
        permisos = ia_usuarios_leer()
        dias = int(config_leer().get("dias_prueba", 7) or 7)
        filas = {}

        def _fila(uid, usuario, rol, email=""):
            if not uid:
                return
            perm, motivo, desde, auto = ia_permiso_usuario(uid)
            filas[uid] = {
                "usuario_id": uid,
                "usuario": usuario or uid,
                "rol": rol or "",
                "email": email or "",
                "ia_permitida": perm,
                "ia_motivo": motivo,
                "ia_desde": (
                    time.strftime("%Y-%m-%d %H:%M", time.localtime(desde))
                    if desde
                    else ""
                ),
                "ia_auto": auto,
            }

        for u in usuarios_leer():
            _fila(u.get("id"), u.get("usuario"), u.get("rol"), u.get("email"))
        try:
            for uid, fu in (_free_leer().get("usuarios") or {}).items():
                _fila(
                    uid,
                    fu.get("usuario") or ("free_" + str(uid)),
                    "free",
                    fu.get("email"),
                )
        except Exception:
            pass
        # Permisos de usuarios que ya no están en la lista (cuentas borradas):
        # se muestran igual, para que el administrador vea que siguen bloqueados.
        for uid, f in permisos.items():
            if uid not in filas:
                _fila(uid, uid, "", "")
        self._json(
            {"ok": True, "usuarios": sorted(filas.values(), key=lambda x: x["usuario"])}
        )

    def _api_admin_ia_usuario(self):
        """Permite o bloquea la IA de UN usuario (o de varios de una vez).

        El bloqueo es individual e independiente del interruptor global. No
        toca los datos de la cuenta: el permiso vive en ia_usuarios.json."""
        if not self._requiere_admin():
            self._json({"ok": False, "error": _msg("solo_admin", self.headers)}, 403)
            return
        ses = self._sesion_actual() or {}
        admin = ses.get("usuario", "admin")
        p = self._cuerpo()
        uids = p.get("usuario_id") or []
        if isinstance(uids, str):
            uids = [uids]
        uids = [str(u).strip() for u in (uids or []) if str(u).strip()]
        if not uids:
            self._json(
                {"ok": False, "error": _msg("ad_sin_usuario", self.headers)}, 400
            )
            return
        permitida = bool(p.get("permitida"))
        motivo = str(p.get("motivo") or "")[:200]
        for uid in uids:
            ia_fijar_permiso(uid, permitida, motivo, admin)
        self._json(
            {"ok": True, "cambiados": len(uids), "permiso": ia_permiso_usuario(uids[0])}
        )

    def _api_admin_ia_historial(self):
        """Historial de uso: global o de UN usuario, con sus números.

        `limite` acota las últimas peticiones que se devuelven enteras (con su
        resumen auditable); las estadísticas se calculan sobre todo el registro
        del periodo pedido."""
        if not self._requiere_admin():
            self._json({"ok": False, "error": _msg("solo_admin", self.headers)}, 403)
            return
        p = self._cuerpo() or {}
        uid = str(p.get("usuario_id") or "").strip() or None
        dias = p.get("dias")
        try:
            dias = int(dias) if dias else None
        except (TypeError, ValueError):
            dias = None
        limite = p.get("limite")
        try:
            limite = max(1, min(500, int(limite or 100)))
        except (TypeError, ValueError):
            limite = 100
        stats = uso_estadisticas(uid, dias)
        lineas = uso_leer()
        if uid:
            lineas = [l for l in lineas if l.get("usuario_id") == uid]
        if dias:
            corte = time.time() - dias * 86400
            lineas = [
                l
                for l in lineas
                if float(l.get("epoch") or 0) >= corte or not l.get("epoch")
            ]
        peticiones = []
        for l in lineas[-limite:][::-1]:
            peticiones.append(
                {
                    "ts": l.get("ts", ""),
                    "usuario": l.get("usuario", ""),
                    "usuario_id": l.get("usuario_id", ""),
                    "rol": l.get("rol", ""),
                    "funcion": l.get("funcion", ""),
                    "tarea": l.get("tarea", ""),
                    "proveedor": l.get("proveedor", ""),
                    "proveedor_pedido": l.get("proveedor_pedido", ""),
                    "modelo": l.get("modelo", ""),
                    "resultado": l.get("resultado")
                    or ("ok" if l.get("ok") else "fallo"),
                    "ok": bool(l.get("ok")),
                    "error": l.get("error", ""),
                    "motivo": l.get("motivo", ""),
                    "duracion_s": l.get("duracion_s"),
                    "prompt_len": l.get("prompt_len", 0),
                    "prompt_sha": l.get("prompt_sha", ""),
                    "prompt_resumen": l.get("prompt_resumen", ""),
                    "tokens": l.get("tokens"),
                    "reintentos": l.get("reintentos", 0),
                }
            )
        self._json(
            {
                "ok": True,
                "stats": stats,
                "peticiones": peticiones,
                "total_periodo": stats.get("total", 0),
            }
        )

    def _api_admin_ia_alertas(self):
        """Avisos de uso anormal (picos, errores seguidos, consumo
        desproporcionado) y quién está bloqueado ahora mismo. Solo administrador."""
        if not self._requiere_admin():
            self._json({"ok": False, "error": _msg("solo_admin", self.headers)}, 403)
            return
        self._json(
            {
                "ok": True,
                "alertas": ia_alertas(cabeceras=self.headers),
                "cambios": ia_admin_log_leer(40),
            }
        )

    def _api_admin_ffmpeg_prueba(self):
        """Prueba REAL de FFmpeg, no un «el fichero existe».

        Comprueba que la ruta que devuelve `imageio_ffmpeg` existe y se puede
        ejecutar, la versión y la compilación, los codecs y muxers que usa
        SkateDS, y hace una codificación de verdad con un fichero de prueba
        generado al vuelo (nada de material de usuarios)."""
        if not self._requiere_admin():
            self._json({"ok": False, "error": _msg("solo_admin", self.headers)}, 403)
            return
        import subprocess

        ruta = self._ruta_ffmpeg()
        if not ruta or not os.path.exists(ruta):
            self._json(
                {
                    "ok": False,
                    "error": _msg("ad_sin_ffmpeg", self.headers),
                    "detalle": _msg("ad_ffmpeg_no", self.headers),
                },
                404,
            )
            return
        res = {"ok": True, "ruta": ruta, "tamano": os.path.getsize(ruta), "pruebas": []}

        def _correr(args, timeout=90):
            try:
                p = subprocess.run([ruta] + args, capture_output=True, timeout=timeout)
                return (
                    p.returncode,
                    (p.stdout or b"").decode("utf-8", "replace"),
                    (p.stderr or b"").decode("utf-8", "replace"),
                )
            except Exception as e:
                return None, "", str(e)[:300]

        def _mirar(nombre, ok, detalle=""):
            res["pruebas"].append(
                {"nombre": nombre, "ok": bool(ok), "detalle": detalle[:400]}
            )
            if not ok:
                res["ok"] = False

        _mirar(
            "el binario existe y se ejecuta",
            os.access(ruta, os.X_OK),
            "%d bytes" % res["tamano"],
        )
        cod, out, err = _correr(["-version"])
        version = (out.splitlines() or [""])[0] if out else ""
        _mirar("ffmpeg -version", cod == 0 and version.startswith("ffmpeg"), version)
        res["version"] = version
        cod, out, err = _correr(["-buildconf"])
        conf = ""
        for l in (out or "").splitlines():
            baja = l.lower()
            if (
                "configuration:" in baja
                or "built with" in baja
                or "gcc" in baja
                or "clang" in baja
            ):
                conf += l.strip() + " "
        _mirar("ffmpeg -buildconf", cod == 0 and bool(conf.strip()), conf.strip()[:380])
        cod, out, err = _correr(["-codecs"])
        codecs = out or ""
        necesarios = ["h264", "aac", "opus", "vorbis", "mp3", "pcm_s16le"]
        faltan = [c for c in necesarios if c not in codecs]
        _mirar(
            "codecs necesarios",
            not faltan,
            "faltan: " + ", ".join(faltan)
            if faltan
            else "h264, aac, opus, vorbis, mp3, pcm_s16le presentes",
        )
        cod, out, err = _correr(["-muxers"])
        muxers = out or ""
        falta_mux = [m for m in ("mp4", "matroska", "ipod", "webm") if m not in muxers]
        _mirar(
            "muxers mp4/m4a/webm",
            not falta_mux,
            "faltan: " + ", ".join(falta_mux)
            if falta_mux
            else "mp4, ipod, matroska, webm presentes",
        )
        # Codificación de verdad: 1 s de vídeo de prueba + seno, y se comprueba
        # que el resultado tiene imagen Y sonido (lo que hace el importador).
        base = os.path.join(DATOS, "_prueba_ffmpeg")
        try:
            os.makedirs(base, exist_ok=True)
            salida = os.path.join(base, "prueba.mp4")
            cod, out, err = _correr(
                [
                    "-y",
                    "-f",
                    "lavfi",
                    "-i",
                    "testsrc2=s=160x120:d=1",
                    "-f",
                    "lavfi",
                    "-i",
                    "sine=frequency=440:duration=1",
                    "-c:v",
                    "libx264",
                    "-preset",
                    "ultrafast",
                    "-c:a",
                    "aac",
                    "-shortest",
                    salida,
                ]
            )
            if cod == 0 and os.path.exists(salida) and os.path.getsize(salida) > 0:
                cod2, out2, err2 = _correr(["-i", salida], timeout=60)
                texto = out2 + err2
                hay_v = "Video:" in texto
                hay_a = "Audio:" in texto
                _mirar(
                    "codifica vídeo+audio de prueba",
                    hay_v and hay_a,
                    "%d bytes · %s · %s"
                    % (
                        os.path.getsize(salida),
                        "vídeo ✓" if hay_v else "vídeo ✗",
                        "audio ✓" if hay_a else "audio ✗",
                    ),
                )
            else:
                _mirar("codifica vídeo+audio de prueba", False, (err or out)[:300])
        except Exception as e:
            _mirar("codifica vídeo+audio de prueba", False, str(e)[:200])
        finally:
            try:
                import shutil

                shutil.rmtree(base, ignore_errors=True)
            except Exception:
                pass
        self._json(res)

    # ---------- Audio con IA externa para el Compositor musical ----------
    #
    # Dos reglas que no se saltan:
    #   1. SIN CLAVE NO HAY NADA. El endpoint existe, pero sin
    #      `ia_audio.key` contesta «no configurado» y no sale a la red:
    #      ni un intento, ni un simulacro. El compositor sigue con su
    #      síntesis local, que es la que funciona sin conexión.
    #   2. SOLO ADMIN, igual que el resto del uso de IA: la cuenta la
    #      paga quien la configura.
    #
    # AVISO HONESTO: la llamada externa NO está verificada porque no hay
    # clave con la que probarla. Lo que sí está probado (con pruebas) es
    # todo lo que hay alrededor: la puerta de administrador, el estado
    # «no configurado», los recortes de parámetros, el límite de tamaño y
    # la construcción de la petición.

    def ia_audio_clave(self):
        """La clave del generador de audio, o «» si no está. Nunca se
        devuelve al cliente: solo se usa para llamar al proveedor."""
        try:
            with open(ARCHIVO_IA_AUDIO, "r", encoding="utf-8") as f:
                return f.read().strip()
        except (OSError, ValueError):
            return ""

    def _api_compositor_ia_estado(self):
        """GET /api/compositor/ia/estado — dice HONESTAMENTE si hay
        generador de audio configurado. Es solo lectura y no sale a la red:
        sirve para que la interfaz pinte el estado real en vez de prometer."""
        if not self._requiere_admin():
            self._json({"ok": False, "error": _msg("ia_solo_admin", self.headers)}, 403)
            return
        clave = self.ia_audio_clave()
        self._json(
            {
                "ok": True,
                "configurado": bool(clave),
                "proveedor": "stability",
                "modelo": IA_AUDIO_MODELO,
                "duracionMax": IA_AUDIO_DURACION_MAX,
                "motivo": "" if clave else _msg("sin_clave", self.headers),
            }
        )

    def _api_compositor_ia_audio(self):
        """POST /api/compositor/ia/audio — genera audio con el proveedor
        externo y devuelve el WAV tal cual (el cliente lo decodifica).

        Sin clave responde {ok:false, configurado:false} y no toca la red.
        Con clave, la respuesta binaria va con Content-Type audio/wav y los
        errores del proveedor salen clasificados (auth, tamaño, tiempo)."""
        if not self._requiere_admin():
            self._json({"ok": False, "error": _msg("ia_solo_admin", self.headers)}, 403)
            return
        p = self._cuerpo()
        descripcion = str(p.get("descripcion", "") or "").strip()
        try:
            duracion = float(p.get("duracion", 30))
        except (TypeError, ValueError):
            duracion = 30.0
        duracion = max(1.0, min(IA_AUDIO_DURACION_MAX, duracion))
        try:
            intensidad = max(0.0, min(1.0, float(p.get("intensidad", 0.6))))
        except (TypeError, ValueError):
            intensidad = 0.6
        if not descripcion:
            self._json(
                {"ok": False, "error": _msg("sin_descripcion", self.headers)}, 400
            )
            return

        clave = self.ia_audio_clave()
        if not clave:
            # Estado HONESTO: no es un error del cliente, es que falta la
            # configuración. 200 con `configurado:false` para que la
            # interfaz lo pinte como lo que es.
            self._json(
                {
                    "ok": False,
                    "configurado": False,
                    "error": _msg("no_configurado", self.headers),
                    "alternativa": "sintesis_local",
                }
            )
            return

        # Prompt: instrumental, sin voz, con la estructura y la evolución
        # que pidió la persona. El modelo no recibe nada del proyecto ni
        # datos personales: solo la descripción musical.
        energia = (
            "suave"
            if intensidad < 0.4
            else "moderada"
            if intensidad < 0.75
            else "intensa"
        )
        prompt = (
            "Instrumental music, no vocals, no lyrics. %s "
            "Duration about %d seconds. Energy: %s. "
            "Suitable for an artistic skating programme."
            % (descripcion, int(duracion), energia)
        )

        cuerpo = {
            "prompt": prompt,
            "seed": 0,
            "output_format": "wav",
            "duration_seconds": int(round(duracion)),
        }
        limite = IA_AUDIO_BYTES_MAX
        try:
            datos = json.dumps(cuerpo).encode("utf-8")
            peticion = urllib.request.Request(
                URL_IA_AUDIO,
                data=datos,
                headers={
                    "Authorization": "Bearer " + clave,
                    "Content-Type": "application/json",
                    "Accept": "audio/wav",
                    "User-Agent": "SkateDS-IA/1.3",
                },
                method="POST",
            )
            with urllib.request.urlopen(
                peticion,
                timeout=300,
                context=_SSL,
            ) as resp:
                tipo = (resp.headers.get("Content-Type") or "").lower()
                bruto = resp.read(limite + 1)
        except urllib.error.HTTPError as e:
            codigo = e.code
            codigo_msg = {
                401: "clave_rechazada",
                402: "sin_creditos",
                403: "cuenta_no_permitida",
                429: "limite",
            }.get(e.code)
            # El motivo que ve el usuario sale en su idioma; el de la
            # auditoría queda en español, que es el idioma estable del
            # registro: así se busca siempre igual.
            ia_anotar_fallo(
                "ia_audio",
                "auth"
                if e.code in (401, 403)
                else "cuota"
                if e.code in (402, 429)
                else "servidor",
                _msg(codigo_msg)
                if codigo_msg
                else _msg("error_proveedor", None, e.code),
            )
            self._json(
                {
                    "ok": False,
                    "error": _msg(codigo_msg, self.headers)
                    if codigo_msg
                    else _msg("error_proveedor", self.headers, e.code),
                },
                502,
            )
            return
            return
        except (urllib.error.URLError, OSError, socket.timeout) as e:
            ia_anotar_fallo("ia_audio", "red", "sin respuesta del proveedor")
            self._json({"ok": False, "error": _msg("sin_respuesta", self.headers)}, 504)
            return
        if len(bruto) > limite:
            self._json(
                {
                    "ok": False,
                    "error": _msg(
                        "demasiado_grande", self.headers, limite // (1024 * 1024)
                    ),
                },
                502,
            )
            return
        if not bruto or ("audio" not in tipo and "octet-stream" not in tipo):
            self._json(
                {
                    "ok": False,
                    "error": _msg("sin_audio", self.headers, tipo or "vacío"),
                },
                502,
            )
            return
        ia_anotar_ok("ia_audio")
        self.send_response(200)
        self.send_header("Content-Type", "audio/wav")
        self.send_header("Content-Length", str(len(bruto)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("X-IA-Modelo", IA_AUDIO_MODELO)
        self.end_headers()
        self.wfile.write(bruto)

    def _ia_opencode(self, c, prompt, contexto):
        """Una llamada a un modelo de OpenCode por su propio cliente.

        Si OpenCode la rechaza (hoy su tier gratuito solo se usa desde
        dentro de OpenCode en algunos modelos), el motivo se apunta en la
        auditoría y en el corte de circuito de ESE modelo, y el
        orquestador sigue con el siguiente candidato: la tarea no se
        pierde por eso. Y si la fuente entera está apagada por fallos
        recientes, ni siquiera se lanza el cliente: se contesta enseguida.
        """
        if opencode_caido():
            return {
                "ok": False,
                "texto": "",
                "modelo": c.get("modelo", ""),
                "error": _msg("opencode_caido", self.headers)
                + (OPENCODE_FALLO["motivo"] or "sin detalle"),
                "parcial": False,
            }
        binario = opencode_binario()
        if not binario:
            return {
                "ok": False,
                "texto": "",
                "modelo": c.get("modelo", ""),
                "error": _msg("opencode_sin", self.headers),
                "parcial": False,
            }
        cuerpo = {
            "prompt": ((contexto + "\n\n") if contexto else "") + prompt,
            "model": {
                "id": str(c.get("modelo", "")),
                "providerID": str(c.get("proveedor", "opencode")),
            },
        }
        inicio_ia = time.time()
        ok, salida, error = _opencode_cli(
            [
                binario,
                "api",
                "POST",
                "/api/experimental/generate",
                "-d",
                json.dumps(cuerpo, ensure_ascii=False),
            ],
            timeout=180,
        )
        if not ok:
            opencode_anotar_fallo(error, c.get("modelo", ""))
            return {
                "ok": False,
                "texto": "",
                "modelo": c.get("modelo", ""),
                "error": error,
                "parcial": False,
            }
        try:
            datos = json.loads(salida)
        except Exception:
            return {
                "ok": False,
                "texto": "",
                "modelo": c.get("modelo", ""),
                "error": _msg("opencode_no_json", self.headers),
                "parcial": False,
            }
        if isinstance(datos, dict) and datos.get("_tag"):
            motivo = str(datos.get("message") or datos.get("_tag"))[:300]
            opencode_anotar_fallo(motivo, c.get("modelo", ""))
            return {
                "ok": False,
                "texto": "",
                "modelo": c.get("modelo", ""),
                "error": motivo,
                "parcial": False,
            }
        texto = ""
        if isinstance(datos, dict) and isinstance(datos.get("data"), dict):
            texto = str(datos["data"].get("text") or "")
        if not texto.strip():
            return {
                "ok": False,
                "texto": "",
                "modelo": c.get("modelo", ""),
                "error": _msg("ia_vacio", self.headers),
                "parcial": False,
            }
        opencode_reponer(c.get("modelo", ""))
        ia_anotar_ok("opencode", round(time.time() - inicio_ia, 3))
        return {
            "ok": True,
            "texto": texto,
            "modelo": c.get("modelo", ""),
            "error": "",
            "parcial": False,
        }

    def _ia_orquestado(
        self, proveedor, prompt, contexto, tarea, excluir=(), funcion=None, ses=None
    ):
        """Selección dinámica + cambio de fuente + estado conservado (§8).

        Al usuario se le devuelve el texto y, si han participado varios
        modelos, «Modelos utilizados: …». El motivo de cada intento fallido
        se queda en uso_ia.jsonl vía `uso_registrar`: de ahí lo mira el
        administrador, no de la pantalla de nadie.

        `excluir` permite failover desde proveedor explícito sin volver a
        gastar el mismo intento que acaba de fallar.
        """
        excluir = set(str(x) for x in (excluir or ()) if x)
        catalogo = catalogo_modelos()
        candidatos = orquestador_seleccionar(tarea, catalogo)
        # La tarea viaja CON el candidato: `_ia_candidato` la necesita para
        # pasarla a `_ia_una` (registro por función y modelo asignado de
        # FreeLLMAPI). Antes se leía un `tarea` que no existía en ese
        # ámbito y la llamada reventaba con NameError en TODOS los
        # candidatos, así que «auto» no podía responder nunca.
        for _c in candidatos:
            _c["tarea"] = tarea
        if proveedor in ("opencode", "freellmapi"):
            candidatos = [c for c in candidatos if c.get("fuente") == proveedor]
        if excluir:
            candidatos = [c for c in candidatos if c.get("fuente") not in excluir]
        estado = orquestador_estado(prompt, tarea)
        if not candidatos:
            self._json(
                {
                    "ok": False,
                    "error": orquestador_error_amable(),
                    "ruta": [],
                    "parcial": "",
                    "parcial_utilizable": False,
                    "completa": False,
                    "proveedores_excluidos": sorted(excluir),
                    "hubo_cambio": False,
                },
                502,
            )
            return

        _quien = ses or {}
        _uid = _quien.get("usuario_id") or ""
        _usu = _quien.get("usuario") or ""
        _rol = _quien.get("rol") or ""

        def _registrar(c, r, intento):
            # Una línea por INTENTO: el recorrido completo (qué fuente se
            # probó, con qué modelo, cuánto tardó, qué tokens dijo y por qué
            # falló) es lo que permite investigar un abuso.
            uso_registrar(
                intento.get("fuente", ""),
                intento.get("modelo", ""),
                intento.get("ok"),
                intento.get("error"),
                len(prompt),
                usuario=_usu,
                usuario_id=_uid,
                rol=_rol,
                funcion=(funcion or tarea),
                tarea=tarea,
                proveedor_pedido=proveedor,
                duracion=(r.get("duracion") if isinstance(r, dict) else None),
                tokens=(r.get("tokens") if isinstance(r, dict) else None),
                reintentos=len(estado.get("intentos", [])),
                prompt=prompt,
            )

        estado = orquestador_ejecutar(
            estado,
            candidatos,
            lambda c: self._ia_candidato(c, prompt, contexto),
            registrar=_registrar,
            latencias=ORQ_LATENCIA,
        )
        # Si la primera tanda se ha agotado en modelos dinámicos (p.ej. muchos
        # modelos gratuitos de OpenCode ordenados por delante), los candidatos
        # fijos configurados (Groq/Vireonix/FreeLLMAPI) no se llegarían a
        # probar nunca con el techo fijo de 4 intentos. Se da una segunda
        # tanda SOLO con esas fuentes que aún no se han intentado; no se
        # reordenan candidatos ni se reinventa la selección.
        if not estado["resultado"] and proveedor not in ("opencode", "freellmapi"):
            probadas = set(i.get("fuente", "") for i in estado.get("intentos", []))
            resto = [
                c
                for c in candidatos
                if c.get("fuente") != "opencode" and c.get("fuente", "") not in probadas
            ]
            if resto:
                estado = orquestador_ejecutar(
                    estado,
                    resto,
                    lambda c: self._ia_candidato(c, prompt, contexto),
                    registrar=_registrar,
                    latencias=ORQ_LATENCIA,
                    max_intentos=4,
                )
        ruta = estado["ruta"]
        if estado["resultado"]:
            ultimo = estado["intentos"][-1] if estado["intentos"] else {}
            self._json(
                {
                    "ok": True,
                    "texto": estado["resultado"],
                    "modelo": ultimo.get("modelo", ""),
                    "proveedor": ultimo.get("fuente", ""),
                    "ruta": ruta,
                    "hubo_cambio": len(ruta) > 1,
                    "completa": True,
                    "parcial_utilizable": False,
                    # Con respuesta completa no queda nada a medias.
                    "parcial": "",
                }
            )
            return
        # Aquí NO se cuenta ningún 429, límite ni nombre interno: se dice
        # lo que tenga configurado el administrador y ya. El detalle
        # técnico de cada intento está en uso_ia.jsonl. El texto conseguido
        # NO se pierde: viaja en `parcial`, marcado como no completo.
        parcial = estado["parcial"]
        self._json(
            {
                "ok": False,
                "error": orquestador_error_amable(),
                "ruta": ruta,
                "parcial": parcial,
                "parcial_utilizable": bool(parcial.strip()),
                "completa": False,
                "proveedores_excluidos": sorted(excluir),
                "hubo_cambio": False,
            },
            502,
        )

    def _ia_catalogo(self):
        """Qué modelos hay ahora mismo (solo administrador).

        Es la misma lista que usa la selección: coste, contexto y estado
        tal y como los devuelve la fuente. No lleva credenciales ni nada
        que no se pueda mirar.
        """
        if not self._requiere_admin():
            self._json({"ok": False, "error": _msg("solo_admin", self.headers)}, 403)
            return
        cat = catalogo_modelos()
        self._json(
            {
                "ok": True,
                "descubierto": {
                    k: v
                    for k, v in descubrir_opencode(cabeceras=self.headers).items()
                    if k != "modelos"
                },
                "caido": opencode_caido(),
                "modelos": [
                    {
                        "fuente": c.get("fuente", ""),
                        "modelo": c.get("modelo", ""),
                        "nombre": c.get("nombre", ""),
                        "gratuito": c.get("gratuito"),
                        "estado": c.get("estado", ""),
                        "contexto": c.get("contexto", 0),
                        "salida": c.get("salida", 0),
                        "disponible": c.get("disponible", True),
                        "motivo": c.get("motivo", ""),
                    }
                    for c in cat
                ],
            }
        )

    # ---------- APIs de fuentes oficiales ----------
    def _api_proxy(self):
        p = self._cuerpo()
        try:
            status, tipo, b = self._descargar(
                p.get("url", ""),
                p.get("metodo"),
                p.get("datos"),
                validar_redirecciones=True,
            )
            self._json(
                {
                    "ok": True,
                    "status": status,
                    "tipo": tipo,
                    "cuerpo": self._decodificar(b, tipo),
                }
            )
        except Exception as e:
            self._json({"ok": False, "error": str(e)[:300]}, 502)

    # ---------- Biblioteca (configuración + lectura de catálogo) ----------
    def _api_biblioteca_leer(self):
        """Lee el CATÁLOGO de una fuente externa y devuelve texto.

        LO QUE NO HACE, y es lo importante:

          - NO descarga audio. La respuesta es HTML o JSON, y se limita a
            `MAX_BIBLIOTECA` bytes. Si la fuente contesta con un MP3, se
            devuelve un error: no se reenvía.
          - NO acepta ninguna URL libre. El `id` que llega se busca en la
            configuración guardada y solo se puede pedir ESA. Así no se puede
            usar este endpoint para leer cualquier sitio de Internet.
          - NO guarda lo que lee. Cada consulta vuelve a preguntar a la fuente.
            Si mañana la fuente cambia, el inventario cambia con ella.

        Por qué va por el servidor y no desde el navegador: la página de una
        carpeta de Google Drive no envía cabeceras CORS, así que el navegador
        no puede leerla directamente. Pedirla por aquí es la vía que la propia
        fuente ofrece, no un rodeo para saltarse nada: es una consulta pública,
        sin sesión y sin credenciales.
        """
        if not self._sesion_actual():
            self._json(
                {"ok": False, "error": _msg("sesion_requerida", self.headers)}, 403
            )
            return
        p = self._cuerpo()
        ident = str(p.get("id", ""))[:60]
        cfg = biblioteca_config_leer().get(ident)
        if not cfg:
            self._json(
                {
                    "ok": False,
                    "codigo": "SIN_CONFIGURAR",
                    "error": _msg("bib_fuente_no_config", self.headers),
                }
            )
            return
        url = str(cfg.get("url", "")).strip()
        if not url:
            self._json(
                {
                    "ok": False,
                    "codigo": "SIN_CONFIGURAR",
                    "error": _msg("bib_fuente_sin_url", self.headers),
                }
            )
            return

        # El SERVIDOR decide a qué URL se lee, no quien la pide. La que se pide
        # tiene que ser la guardada; si el cliente manda otra, se ignora.
        # Lo único que se acepta de fuera es una SUBcarpeta de Drive (un id,
        # nunca una URL) para poder navegar por dentro de la carpeta guardada.
        carpeta = str(p.get("carpeta", ""))[:64]
        destino = self._url_biblioteca(
            ident, url, str(cfg.get("tipo", "") or ""), carpeta
        )
        if not destino:
            self._json(
                {
                    "ok": False,
                    "codigo": "DOMINIO_NO_PERMITIDO",
                    "error": _msg("bib_dominio_no_permitido", self.headers),
                }
            )
            return

        try:
            # Si el catálogo está en ESTA misma instalación, se lee del disco.
            # Pedírselo a uno mismo por la red no funcionaría: la petición
            # saldría sin sesión y volvería la pantalla de acceso. Y además es
            # más rápido y no depende de que el puerto esté abierto.
            local = self._archivo_local(destino)
            if local:
                with open(local, "rb") as f:
                    cuerpo = f.read(MAX_BIBLIOTECA + 1)
                if len(cuerpo) > MAX_BIBLIOTECA:
                    self._json(
                        {
                            "ok": False,
                            "codigo": "DEMASIADO_GRANDE",
                            "error": _msg("bib_catalogo_grande", self.headers),
                        }
                    )
                    return
                status, tipo = 200, "application/json"
            else:
                status, tipo, cuerpo = self._descargar(
                    destino,
                    "GET",
                    None,
                    MAX_BIBLIOTECA,
                    hosts=self._hosts_biblioteca(),
                    timeout=30,
                    validar_redirecciones=True,
                )
        except ValueError as e:
            self._json({"ok": False, "codigo": "RECHAZADO", "error": str(e)[:200]})
            return
        except Exception as e:
            self._json({"ok": False, "codigo": "NO_DISPONIBLE", "error": str(e)[:200]})
            return

        # Si lo que contesta es audio, no se reenvía: la biblioteca no es un
        # almacén de música y este endpoint no lo va a ser.
        if re.match(r"^\s*(audio|video)/", tipo or "", re.I):
            self._json(
                {
                    "ok": False,
                    "codigo": "ES_AUDIO",
                    "error": _msg("bib_url_es_audio", self.headers),
                }
            )
            return

        texto = self._decodificar(cuerpo, tipo)
        if len(texto) > MAX_BIBLIOTECA:
            texto = texto[:MAX_BIBLIOTECA]
        # La navegación por la biblioteca es, además, la única forma barata de
        # saber qué piezas hay realmente dentro de la fuente: son estos mismos
        # listados los que se usan después para autorizar la descarga de audio.
        self._registrar_listado(ident, self._carpeta_de_destino(destino), texto)
        self._json(
            {"ok": True, "status": status, "tipo": tipo, "texto": texto, "id": ident}
        )

    # ---------- Verificación de pertenencia al catálogo ----------
    # El endpoint /api/biblioteca/audio necesita verificar que la pieza
    # solicitada pertenece al catálogo autorizado de la fuente. Sin esta
    # comprobación, cualquiera que conozca un ID de Google Drive podría pedir
    # audio de cualquier archivo público.
    #
    # POR QUÉ NO BASTA MIRAR LA RAÍZ
    #
    # La fuente es un ÁRBOL, no una lista plana: la pieza que alguien quiere
    # analizar está dentro de una subcarpeta («00 RETRO 70 80 90»), y su id no
    # aparece nunca en el listado de la raíz. Buscarlo solo ahí devolvía
    # `PIEZA_NO_AUTORIZADA` para todas las pistas que no estuvieran en el primer
    # nivel, es decir, para prácticamente toda la biblioteca. Recorrer el árbol
    # entero tampoco vale: la fuente llegó a tener 1289 carpetas y casi 50.000
    # archivos, y hacerlo en cada petición son cientos de descargas a Drive.
    #
    # CÓMO SE RESUELVE
    #
    # Con una cadena de confianza construida sobre lo que el servidor YA lee.
    # Cada listado que se sirve de una fuente se anota: la carpeta de la que
    # salió y las ids que tenía dentro. La carpeta raíz está autorizada por la
    # propia configuración del administrador; cualquier carpeta que aparezca en
    # el listado de una carpeta ya autorizada también lo está; y los archivos
    # de esas carpetas son piezas válidas de esa fuente.
    #
    # La ventaja es que no cuesta nada: quien navega por la biblioteca pasa
    # siempre por la raíz y por las carpetas donde están sus pistas, así que
    # para cuando alguien pulsa «Analizar» la pieza ya está anotada. Y la
    # seguridad NO baja: una carpeta que nadie ha visto listarse no autoriza
    # nada, y lo que no se puede comprobar se deniega.

    _CATALOGO_CACHE = {}  # {ident: {"t", "texto", "firma"}}
    _CATALOGO_LOCK = threading.Lock()
    CATALOGO_CACHE_TTL = 600  # 10 minutos con catálogo leído bien
    CATALOGO_CACHE_TTL_FALLO = 60  # 1 minuto si no se pudo comprobar

    # Piezas y carpetas ya demostradas como parte de cada fuente.
    _ARBOL = {}  # {ident: {"t", "firma", "carpetas", "piezas"}}
    _ARBOL_LOCK = threading.Lock()
    ARBOL_TTL = 3600  # una hora: el contenido de una biblioteca cambia poco

    # Un listado de Drive separa las carpetas de los archivos por el enlace que
    # lleva cada entrada, no por el texto: la etiqueta de la carpeta sale
    # traducida según el idioma, el enlace no.
    _ENTRADA_DRIVE = re.compile(
        r'id="entry-([A-Za-z0-9_-]{10,})"[^>]*>(.*?)'
        r'flip-entry-title">.*?</div>',
        re.S,
    )
    _ENLACE_CARPETA_DRIVE = re.compile(r"/drive/folders/([A-Za-z0-9_-]{10,})")

    def _carpeta_de_destino(self, destino):
        """La id de carpeta que se ha leído, tal y como va en la dirección.

        La compone `_url_biblioteca`, que es la única que decide la dirección,
        así que aquí no se acepta nada de fuera: se lee de lo que ya se va a
        pedir y punto.
        """
        m = re.search(r"[?&]id=([A-Za-z0-9_-]{10,})", destino or "")
        return m.group(1) if m else ""

    def _carpeta_raiz(self, ident):
        """La id de la carpeta raíz de la fuente, según su configuración."""
        cfg = biblioteca_config_leer().get(ident) or {}
        return self._carpeta_de_destino(
            self._url_biblioteca(
                ident, str(cfg.get("url", "")), str(cfg.get("tipo", "") or ""), ""
            )
        )

    def _arbol_entrada(self, ident):
        """El registro de árbol de una fuente, o uno nuevo si caducó o no hay."""
        firma = self._firma_fuente(ident)
        ahora = time.time()
        e = self._ARBOL.get(ident)
        if e and e.get("firma") == firma and ahora - e["t"] < self.ARBOL_TTL:
            return e
        e = {
            "t": ahora,
            "firma": firma,
            "carpetas": {self._carpeta_raiz(ident)},
            "piezas": set(),
        }
        self._ARBOL[ident] = e
        return e

    def _registrar_listado(self, ident, carpeta, texto):
        """Anota qué contiene una carpeta que se ha leído de una fuente.

        Solo anota si la carpeta ya está autorizada (es la raíz, o apareció en
        el listado de otra carpeta autorizada). Si no lo está, el listado se
        ignora para este propósito: sirve para leer, que es lo que ya se hacía,
        pero no da acceso al audio de lo que contenga.
        """
        cfg = biblioteca_config_leer().get(ident) or {}
        if str(cfg.get("tipo", "") or "") != "gdrive_publico":
            return
        carpeta = str(carpeta or "")
        if not carpeta or not texto or self._ENLACE_CARPETA_DRIVE.search(carpeta):
            return

        with self._ARBOL_LOCK:
            e = self._arbol_entrada(ident)
            e["t"] = time.time()
            if carpeta not in e["carpetas"]:
                # Carpeta sin probar: se puede leer, pero lo que haya dentro no
                # cuenta como contenido de esta fuente.
                return
            for eid, bloque in self._ENTRADA_DRIVE.findall(texto):
                if self._ENLACE_CARPETA_DRIVE.search(bloque):
                    e["carpetas"].add(eid)
                else:
                    e["piezas"].add(eid)

    def _firma_fuente(self, ident):
        """Huella de la configuración de una fuente, para invalidar la caché.

        Cambia si el administrador cambia la URL, el tipo o si la fuente está
        habilitada. Dos fuentes distintas nunca comparten caché porque la
        clave es el propio identificador.
        """
        cfg = biblioteca_config_leer().get(ident)
        if not cfg:
            return ""
        return "|".join(
            [
                str(cfg.get("url", "")).strip(),
                str(cfg.get("tipo", "") or ""),
                "1" if cfg.get("habilitada", True) else "0",
            ]
        )

    def _catalogo_texto(self, ident):
        """Obtiene el texto del catálogo de una fuente (HTML o JSON).

        Devuelve el texto del catálogo, o None si no se puede obtener.
        Reutiliza la misma lógica que _api_biblioteca_leer.
        """
        cfg = biblioteca_config_leer().get(ident)
        if not cfg:
            return None

        url = str(cfg.get("url", "")).strip()
        if not url:
            return None

        tipo = str(cfg.get("tipo", "") or "")
        destino = self._url_biblioteca(ident, url, tipo, "")
        if not destino:
            return None

        try:
            # Si el catálogo está en ESTA misma instalación, se lee del disco.
            local = self._archivo_local(destino)
            if local:
                with open(local, "rb") as f:
                    cuerpo = f.read(MAX_BIBLIOTECA + 1)
                if len(cuerpo) > MAX_BIBLIOTECA:
                    return None
                status, tipo_resp = 200, "application/json"
            else:
                status, tipo_resp, cuerpo = self._descargar(
                    destino,
                    "GET",
                    None,
                    MAX_BIBLIOTECA,
                    hosts=self._hosts_biblioteca(),
                    timeout=30,
                    validar_redirecciones=True,
                )
        except Exception:
            return None

        # Si lo que contesta es audio, no es un catálogo.
        if re.match(r"^\s*(audio|video)/", tipo_resp or "", re.I):
            return None

        texto = self._decodificar(cuerpo, tipo_resp)
        if len(texto) > MAX_BIBLIOTECA:
            texto = texto[:MAX_BIBLIOTECA]
        return texto

    def _pieza_en_catalogo(self, ident, pieza):
        """Verifica que una pieza pertenece al catálogo autorizado de una fuente.

        Devuelve True si la pieza está dentro del árbol ya demostrado de ESA
        fuente, y False en cualquier otro caso. False es la respuesta por
        defecto: si no se puede comprobar, se deniega.

        Primero se mira lo ya anotado, que es lo rápido. Solo si ahí no está se
        lee el listado de la raíz, una vez, para recoger las piezas que viven
        justo en el primer nivel: esas no dependen de que nadie haya navegado
        antes.
        """
        with self._ARBOL_LOCK:
            if pieza in self._arbol_entrada(ident)["piezas"]:
                return True

        if not self._raiz_pendiente(ident):
            return False

        texto = self._catalogo_texto(ident)
        with self._CATALOGO_LOCK:
            self._CATALOGO_CACHE[ident] = {
                "t": time.time(),
                "firma": self._firma_fuente(ident),
                "texto": texto,
                "ttl": self.CATALOGO_CACHE_TTL
                if texto is not None
                else self.CATALOGO_CACHE_TTL_FALLO,
            }
        if texto is None:
            return False

        self._registrar_listado(ident, self._carpeta_raiz(ident), texto)
        with self._ARBOL_LOCK:
            return pieza in self._arbol_entrada(ident)["piezas"]

    def _raiz_pendiente(self, ident):
        """¿Falta por leer el listado de la raíz de esta fuente?"""
        ahora = time.time()
        with self._CATALOGO_LOCK:
            e = self._CATALOGO_CACHE.get(ident)
            if (
                e
                and e.get("firma") == self._firma_fuente(ident)
                and ahora - e["t"] < e.get("ttl", self.CATALOGO_CACHE_TTL)
            ):
                return False
        return True

    def _catalogo_cache_limpiar(self, ident=None):
        """Vacía la caché del catálogo (todo, o solo la de una fuente).

        Se llama cuando cambia la configuración de biblioteca, para no esperar
        a que caduque una entrada que ya no describe la fuente real.

        EL ÁRBOL NO SE TOCA, y esto es importante. `biblioGuardarEstado()`
        manda un POST a este mismo endpoint DESPUÉS DE CADA LECTURA del
        catálogo (guarda id, estado y fecha en la Raspberry), así que tirar aquí
        el árbol borraba la cadena de confianza en cuanto se construía: la
        subcarpeta recién leída dejaba de estar autorizada y TODO el audio de
        dentro de una carpeta caía en `PIEZA_NO_AUTORIZADA` — el fallo que
        costó un buen rato de depurar. La invalidación del árbol ya está en
        `_arbol_entrada()`, que compara la firma de la configuración en cada
        acceso: si la fuente cambia de verdad, la entrada se sustituye sola.
        """
        with self._CATALOGO_LOCK:
            if ident is None:
                self._CATALOGO_CACHE.clear()
            else:
                self._CATALOGO_CACHE.pop(ident, None)

    def _api_biblioteca_audio(self):
        """Entrega el AUDIO de una pieza de la biblioteca, y nada más.

        Existe para que el ANÁLISIS MUSICAL se haga en el dispositivo de quien
        está usando MDS, no en esta máquina. Aquí no se decodifica nada: el
        archivo se pide a la fuente, se pasa de largo y se tira. El trabajo
        musical entero —decodificar, detectar pulsos, tempo, energía— lo hace el
        navegador con el analizador que ya tiene (`js/motores/analisis.js`).

        LO QUE ESTE ENDPOINT NO ES:

          - NO acepta ninguna URL. Del cliente solo se leen DOS identificadores:
            la fuente (`id`) y la pieza (`pieza`). La dirección se compone aquí,
            con la misma fuente guardada que usa `/api/biblioteca/leer`. Nadie
            puede hacer que el servidor baje nada de una dirección que él elija.
          - NO crea permisos. Pide lo mismo que la biblioteca de siempre: sesión
            válida y fuente configurada por el administrador. Sin sesión no hay
            audio, igual que sin sesión no hay catálogo.
          - NO guarda nada. Ni en disco, ni en la caché de MDS, ni en el
            proyecto. Los bytes viajan una vez y se terminan.
          - NO lee direcciones internas. Cada redirección se vuelve a validar
            (`_RedirAcotada`), porque un «ve a otra parte» es la forma más
            fácil de leaky hacia un ordenador de la red de casa.
        """
        if not self._sesion_actual():
            self._json(
                {
                    "ok": False,
                    "codigo": "SIN_SESION",
                    "error": _msg("sesion_requerida", self.headers),
                },
                403,
            )
            return

        p = self._cuerpo()
        ident = str(p.get("id", ""))[:60]
        pieza = str(p.get("pieza", ""))

        # La fuente tiene que estar guardada por el administrador. Si no existe,
        # no se compone ninguna dirección y no se sale a la red.
        cfg = biblioteca_config_leer().get(ident)
        if not cfg:
            self._json(
                {
                    "ok": False,
                    "codigo": "SIN_CONFIGURAR",
                    "error": _msg("bib_fuente_no_config", self.headers),
                }
            )
            return

        tipo = str(cfg.get("tipo", "") or "")
        if tipo != "gdrive_publico":
            # Un manifiesto declara enlaces de audio en su propio contenido, o
            # sea que puede apuntar a cualquier sitio. Proxyar eso abriría una
            # puerta a que el servidor bajase de direcciones no previstas, así
            # que aquí no se adivina: se dice que no y la pieza se abre en su
            # catálogo, que es lo que se ha hecho siempre.
            self._json(
                {
                    "ok": False,
                    "codigo": "SIN_AUDIO_PROPIO",
                    "error": _msg("bib_fuente_sin_audio", self.headers),
                }
            )
            return

        # El id de Drive es un identificador opaco: letras, números, guion y
        # guion bajo. Se comprueba ANTES de meterlo en una URL para que un id
        # manipulado no pueda añadir un parámetro, un «../» o un «@» que
        # cambiara el destino de la petición.
        #
        # Aquí no se RECORTA: un id demasiado largo se rechaza entero. Recortarlo
        # convertiría un id de 200 caracteres en otro de 128 que sí parece
        # válido, y la comprobación de longitud no serviría de nada.
        if len(pieza) > 128 or not re.match(r"^[A-Za-z0-9_-]{10,128}$", pieza):
            self._json(
                {
                    "ok": False,
                    "codigo": "PIEZA_INVALIDA",
                    "error": _msg("bib_pieza_sin_id", self.headers),
                }
            )
            return
        # Verificación de pertenencia al catálogo autorizado.
        # La pieza debe estar en el catálogo de la fuente para que se
        # permita el acceso al audio. Si el catálogo no está disponible
        # o la pieza no está en él, se deniega el acceso (no se autoriza
        # por defecto).
        if not self._pieza_en_catalogo(ident, pieza):
            self._json(
                {
                    "ok": False,
                    "codigo": "PIEZA_NO_AUTORIZADA",
                    "error": _msg("bib_pieza_no_autorizada", self.headers),
                }
            )
            return

        url = "https://drive.google.com/uc?export=download&id=" + urllib.parse.quote(
            pieza
        )

        # Creamos un CookieJar compartido para mantener las cookies entre la
        # petición inicial y la de confirmación (necesario para Drive).
        cookie_jar = http.cookiejar.CookieJar()

        try:
            status, ctipo, cuerpo, _ = self._descargar_acotada(
                url,
                HOSTS_AUDIO,
                MAX_AUDIO_BIBLIOTECA,
                timeout=45,
                cookie_jar=cookie_jar,
            )
        except ValueError as e:
            texto = str(e)
            codigo = "DEMASIADO_GRANDE" if "demasiado grande" in texto else "RECHAZADO"
            self._json({"ok": False, "codigo": codigo, "error": texto[:200]})
            return
        except urllib.error.HTTPError as e:
            self._json(
                {
                    "ok": False,
                    "codigo": "NO_DISPONIBLE",
                    "error": _msg("bib_http", self.headers) % e.code,
                }
            )
            return
        except Exception:
            # El detalle técnico no sale hacia el cliente: puede traer rutas,
            # nombres de contenedor o direcciones internas.
            self._json(
                {
                    "ok": False,
                    "codigo": "NO_DISPONIBLE",
                    "error": _msg("bib_no_traer_audio", self.headers),
                }
            )
            return

        if not cuerpo:
            self._json(
                {
                    "ok": False,
                    "codigo": "VACIO",
                    "error": _msg("bib_archivo_vacio", self.headers),
                }
            )
            return

        # Drive responde con `text/html` cuando avisa de que el archivo es
        # grande o de que hay que confirmar la descarga: en ese caso lo que ha
        # llegado es una página, no la música. Intentamos extraer el token de
        # confirmación y reintentar la descarga.
        #
        # A veces, además, Drive contesta con una página SUELTA, sin token y sin
        # motivo aparente —una comprobación antitráfico o un corte momentáneo— y
        # al pedirlo otra vez llega el audio. Por eso, si no hay token, se
        # reintenta UNA vez antes de rendirse. La página nunca se entrega al
        # analizador en ningún caso: esto solo cambia cuándo se dice que no.
        if re.match(r"^\s*text/html", ctipo or "", re.I):
            confirm_token = _extraer_token_confirmacion_drive(cuerpo)
            if confirm_token:
                # Reintentar con el token de confirmación, usando el MISMO
                # CookieJar para mantener las cookies de sesión.
                confirm_url = url + "&confirm=" + urllib.parse.quote(confirm_token)
                try:
                    status, ctipo, cuerpo, _ = self._descargar_acotada(
                        confirm_url,
                        HOSTS_AUDIO,
                        MAX_AUDIO_BIBLIOTECA,
                        timeout=45,
                        cookie_jar=cookie_jar,
                    )
                except Exception:
                    self._json(
                        {
                            "ok": False,
                            "codigo": "NO_DISPONIBLE",
                            "error": _msg("bib_drive_no_confirmado", self.headers),
                        }
                    )
                    return
            else:
                try:
                    status, ctipo, cuerpo, _ = self._descargar_acotada(
                        url,
                        HOSTS_AUDIO,
                        MAX_AUDIO_BIBLIOTECA,
                        timeout=45,
                        cookie_jar=cookie_jar,
                    )
                except Exception:
                    pass  # el motivo lo dirá la comprobación de abajo
                if re.match(r"^\s*text/html", ctipo or "", re.I):
                    self._json(
                        {
                            "ok": False,
                            "codigo": "NO_ES_AUDIO",
                            "error": _msg("bib_drive_pagina", self.headers),
                        }
                    )
                    return

        # Aunque el content-type diga «audio» o «application», si el CUERPO es
        # una PÁGINA la fuente no ha entregado audio. Antes un
        # `application/octet-stream` con HTML dentro pasaba este filtro y se
        # mandaba a `decodeAudioData`, que fallaba con un error incomprensible;
        # ahora se corta aquí. El audio real nunca empieza por «<».
        if cuerpo.lstrip()[:1] == b"<":
            self._json(
                {
                    "ok": False,
                    "codigo": "NO_ES_AUDIO",
                    "error": _msg("bib_pagina_no_audio", self.headers),
                }
            )
            return

        # `audio/mpeg` es lo normal, pero Google no siempre lo dice bien. Si lo
        # que llega no parece audio de ningún modo, se dice en vez de enviar
        # basura a `decodeAudioData`.
        if not re.match(
            r"^\s*(audio|application)/", ctipo or "", re.I
        ) and not cuerpo.startswith((b"ID3", b"\xff\xfb", b"\xff\xf3", b"\xff\xf2")):
            self._json(
                {
                    "ok": False,
                    "codigo": "NO_ES_AUDIO",
                    "error": _msg("bib_no_es_audio", self.headers),
                }
            )
            return

        if not re.match(r"^\s*audio/", ctipo or "", re.I):
            ctipo = "audio/mpeg"

        # Se manda tal cual, sin guardarlo. `no-store` evita que el navegador
        # ni un intermediary lo dejen en una caché de disco.
        self.send_response(200)
        self.send_header("Content-Type", ctipo)
        self.send_header("Content-Length", str(len(cuerpo)))
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Disposition", 'inline; filename="pieza.mp3"')
        self.end_headers()
        try:
            self.wfile.write(cuerpo)
        except (BrokenPipeError, ConnectionResetError):
            # La persona canceló o cerró la pestaña: no es un fallo del servidor.
            pass

    def _archivo_local(self, url):
        """Si la URL apunta a esta misma instalación, devuelve la ruta en disco.

        Se usa para leer un catálogo propio sin salir a la red. Sale None si la
        URL es de otro sitio, o si al convertirla se sale de la carpeta de la
        aplicación: eso último es lo importante, porque sin comprobarlo una
        URL con «..» podría leer cualquier fichero del servidor.
        """
        partes = urllib.parse.urlparse(url or "")
        host = (partes.hostname or "").lower()
        propio = (partes.hostname or "").lower() == (
            urllib.parse.urlparse(config_leer().get("url_publica") or "").hostname or ""
        ).lower()
        if not (host in ("localhost", "127.0.0.1", "[::1]") or propio):
            return None
        rel = urllib.parse.unquote(partes.path or "").lstrip("/")
        destino = os.path.normpath(os.path.join(BASE, rel))
        # La ruta tiene que seguir dentro de la carpeta de la aplicación.
        if not destino.startswith(os.path.normpath(BASE) + os.sep):
            return None
        if not os.path.isfile(destino):
            return None
        return destino

    def _hosts_biblioteca(self):
        """Dominios que la biblioteca puede leer, con el local incluido.

        El local (localhost / 127.0.0.1) se admite porque en pruebas vive ahí
        el catálogo de ejemplo, y porque quien monta su catálogo en la misma
        máquina que la app tiene derecho a usarlo. No se admite «0.0.0.0» ni
        rangos: son nombres exactos o nada.
        """
        return set(HOSTS_BIBLIOTECA) | {"localhost", "127.0.0.1", "[::1]"}

    def _url_biblioteca(self, ident, url, tipo="", carpeta=""):
        """Construye (y valida) la URL que se va a leer.

        Solo dos formas: una carpeta de Drive, o un JSON de manifiesto. Cualquier
        otra cosa se rechaza aquí, antes de salir a la red.

        Quien dice CÓMO se lee la fuente es su `tipo` guardado, no su `id`: así
        una fuente que el administrador añade a mano (id `fuente_1`) se lee igual
        que la que trae el código. El `id` solo se sigue mirando para las
        configuraciones antiguas, guardadas antes de que hubiera `tipo`.

        `carpeta` es la SUBcarpeta a la que se ha navegado desde la lista. Solo
        se acepta si tiene forma de id de Drive; cualquier otra cosa —una URL,
        por ejemplo, que es lo que manda el lector de manifiestos— se ignora y
        se lee la raíz de la fuente.
        """
        es_drive = tipo == "gdrive_publico" or (not tipo and ident == "gdrive")
        if es_drive:
            cand = str(carpeta or "")
            c = cand if re.match(r"^[A-Za-z0-9_-]{10,}$", cand) else ""
            if not c:
                m = re.search(
                    r"/drive/(?:folders|u/[01]/folders)/([A-Za-z0-9_-]{10,})", url
                )
                if m:
                    c = m[1]
            if not c:
                m = re.search(r"[?&]id=([A-Za-z0-9_-]{10,})", url)
                if m:
                    c = m[1]
            if not c:
                return ""
            # Se pide la vista PÚBLICA de la carpeta (la misma página, en su
            # forma de HTML sin JavaScript) y no la de arriba: esa otra se
            # queda en los cincuenta primeros hijos y no dice cuál es carpeta
            # y cuál es archivo, que es justo lo que hace falta para no
            # enseñar una carpeta como si fuera una canción.
            return "https://drive.google.com/embeddedfolderview?id=" + c
        if tipo == "http_manifiesto" or (not tipo and ident == "http_manifiesto"):
            host = (urllib.parse.urlparse(url).hostname or "").lower()
            # `http` solo se admite en local, que es donde vive el catálogo de
            # pruebas. Fuera de aquí tiene que ser `https`: un manifiesto que
            # viaja en claro se puede modificar por el camino.
            if re.match(r"^http://", url or ""):
                if host not in ("localhost", "127.0.0.1", "[::1]"):
                    return ""
            elif not re.match(r"^https://", url or ""):
                return ""
            if (
                host not in HOSTS_BIBLIOTECA
                and not _host_propio(host)
                and host not in ("localhost", "127.0.0.1", "[::1]")
            ):
                return ""
            return url
        return ""

    # ---------- Biblioteca: configuración (solo admin) ----------
    def _api_biblioteca_config(self):
        if not self._sesion_actual():
            self._json(
                {"ok": False, "error": _msg("sesion_requerida", self.headers)}, 403
            )
            return
        if self._es_accion():
            if not self._requiere_admin():
                self._json(
                    {"ok": False, "error": _msg("solo_admin", self.headers)}, 403
                )
                return
            # Al cambiar la configuración se vacía la caché del catálogo: las
            # piezas que se comprobaron contra la fuente anterior ya no
            # describen la fuente de ahora.
            self._catalogo_cache_limpiar()
            self._json(
                {
                    "ok": True,
                    "fuentes": biblioteca_config_lista(
                        biblioteca_config_guardar(self._cuerpo())
                    ),
                }
            )
            return
        # Cualquiera autenticado puede LEER la configuración (para ver si hay
        # fuente), pero solo el administrador puede cambiarla.
        self._json(
            {"ok": True, "fuentes": biblioteca_config_lista(biblioteca_config_leer())}
        )

    def _api_proxy_lote(self):
        p = self._cuerpo()
        items = p.get("items") or []
        if not isinstance(items, list):
            items = []
        items = items[:MAX_LOTE]

        def traer(it):
            ident = str(it.get("id", ""))[:80]
            try:
                status, tipo, b = self._descargar(
                    it.get("url", ""),
                    it.get("metodo"),
                    it.get("datos"),
                    validar_redirecciones=True,
                )
                return {
                    "id": ident,
                    "ok": True,
                    "status": status,
                    "tipo": tipo,
                    "cuerpo": self._decodificar(b, tipo),
                }
            except Exception as e:
                return {"id": ident, "ok": False, "error": str(e)[:300]}

        with ThreadPoolExecutor(max_workers=MAX_HILOS) as pool:
            resultados = list(pool.map(traer, items))
        self._json({"ok": True, "resultados": resultados})

    def _api_sheet_instalar(self):
        # Instalar una hoja oficial ES «cargar un reglamento»: cambia lo que
        # ve toda la gente. Solo el administrador, como el resto de datos
        # reglamentarios. Antes lo podía hacer cualquier usuario que hubiera
        # entrado, y bastaba con llamarlo a mano.
        if not self._requiere_admin():
            self._json(
                {"ok": False, "error": _msg("sheet_solo_admin", self.headers)}, 403
            )
            return
        p = self._cuerpo()
        archivo = str(p.get("archivo", ""))
        fecha = str(p.get("fecha", "")).strip()[:40]
        if not re.match(r"^[A-Za-z0-9_]+\.html$", archivo):
            self._json({"ok": False, "error": _msg("sheet_nombre", self.headers)}, 400)
            return
        destino = os.path.join(BASE, "content-sheets", archivo)
        manifest = os.path.join(BASE, "content-sheets", "manifest.json")
        try:
            sha_antes = None
            if os.path.isfile(destino):
                with open(destino, "rb") as f:
                    sha_antes = hashlib.sha256(f.read()).hexdigest()
            status, tipo, b = self._descargar(
                "https://www.sk8info.org.au/content/" + archivo, max_bytes=MAX_PAGINA
            )
            if status != 200 or b"<html" not in b[:4096].lower():
                raise ValueError("respuesta inesperada (status %s)" % status)
            sha_nuevo = hashlib.sha256(b).hexdigest()
            cambios = []
            if sha_nuevo != sha_antes:
                with open(destino, "wb") as f:
                    f.write(b)
                cambios.append("hoja instalada (%d bytes)" % len(b))
                if os.path.isfile(manifest):
                    with open(manifest, "r", encoding="utf-8") as f:
                        man = json.load(f)
                    for h in man.get("hojas", []):
                        if h.get("archivo") == archivo:
                            h["sha256_local"] = sha_nuevo
                            h["bytes"] = len(b)
                            if fecha:
                                h["actualizada"] = fecha
                            break
                    with open(manifest, "w", encoding="utf-8") as f:
                        json.dump(man, f, ensure_ascii=False, indent=2)
                    cambios.append("manifest.json actualizado")
            self._json(
                {
                    "ok": True,
                    "instalado": sha_nuevo != sha_antes,
                    "sha256_antes": sha_antes,
                    "sha256_nuevo": sha_nuevo,
                    "cambios": cambios,
                }
            )
        except Exception as e:
            self._json({"ok": False, "error": str(e)[:300]}, 502)

    def _api_descargar(self):
        p = self._cuerpo()
        url = str(p.get("url", ""))
        titulo = str(p.get("titulo", ""))
        try:
            if not re.match(r"^https?://", url):
                raise ValueError("solo se permite http/https")
            if not self._host_permitido(url):
                raise ValueError("dominio no permitido")
            nombre = os.path.basename(urllib.parse.urlparse(url).path) or "documento"
            nombre = re.sub(r"[^\w.\-]+", "_", nombre)[:120] or "documento"
            if "." not in nombre:
                nombre += ".pdf"
            fuera = os.path.join(BASE, "reglamentos", "nuevos")
            os.makedirs(fuera, exist_ok=True)
            destino = os.path.join(fuera, nombre)
            n = 1
            raiz, ext = os.path.splitext(destino)
            while os.path.exists(destino):
                destino = "%s_%d%s" % (raiz, n, ext)
                n += 1
            status, tipo, b = self._descargar(
                url, max_bytes=MAX_ARCHIVO, validar_redirecciones=True
            )
            with open(destino, "wb") as f:
                f.write(b)
            rel = os.path.relpath(destino, BASE).replace(os.sep, "/")
            self._json(
                {
                    "ok": True,
                    "ruta": rel,
                    "bytes": len(b),
                    "sha256": hashlib.sha256(b).hexdigest(),
                    "titulo": titulo,
                    "tipo": tipo,
                }
            )
        except Exception as e:
            self._json({"ok": False, "error": str(e)[:300]}, 502)

    # ---------- Importar audio desde URL ----------
    @staticmethod
    def _pistas_de(ruta, ff):
        """Devuelve (tiene_video, tiene_audio) de un archivo multimedia.

        `imageio-ffmpeg` solo trae el binario de FFmpeg (no ffprobe), así que
        se usa `ffmpeg -i` y se lee su salida. Es la comprobación que evita
        entregar un MP4 de solo audio como si fuera un vídeo completo: FFmpeg
        dice qué pistas hay de verdad. Devuelve (None, None) si no se puede
        comprobar (sin FFmpeg, sin permiso de lectura…), para no bloquear el
        flujo de solo-audio que no necesita esta verificación.
        """
        if not ff:
            return (None, None)
        tiene_v = False
        tiene_a = False
        try:
            proc = subprocess.run([ff, "-i", ruta], capture_output=True, timeout=30)
            salida = (proc.stderr or b"").decode("utf-8", "replace")
            for linea in salida.splitlines():
                bajo = linea.lower()
                if "stream #" in bajo and ": video:" in bajo:
                    tiene_v = True
                if "stream #" in bajo and ": audio:" in bajo:
                    tiene_a = True
            return (tiene_v, tiene_a)
        except Exception:
            return (None, None)

    @staticmethod
    def _ruta_ffmpeg():
        """Ruta al binario de FFmpeg que trae `imageio-ffmpeg`, o None.

        `imageio-ffmpeg` ya estaba en el entorno (lo instala pip junto con
        otras librerías de imagen) y trae un FFmpeg estático para macOS
        x86_64. No se instala nada nuevo: solo se localiza. Devuelve None si
        el paquete no está, para que yt-dlp siga funcionando sin él en el
        camino de solo-audio.
        """
        try:
            import imageio_ffmpeg

            ruta = imageio_ffmpeg.get_ffmpeg_exe()
            return ruta if (ruta and os.path.exists(ruta)) else None
        except Exception:
            return None

    def _formatos_de(self, url):
        """Los formatos que la página ofrece de verdad, sin descargar nada.

        Devuelve la lista de yt-dlp, o None si no se ha podido consultar. Es la
        única forma de saber si se puede entregar un vídeo: pedir un selector a
        ciegas y esperar es lo que producía el fallo.
        """
        try:
            import yt_dlp

            with yt_dlp.YoutubeDL(
                {
                    "quiet": True,
                    "no_warnings": True,
                    "noprogress": True,
                    "skip_download": True,
                    "socket_timeout": 30,
                    "retries": 1,
                }
            ) as y:
                info = y.extract_info(url, download=False)
            if isinstance(info, dict):
                return info.get("formats") or []
        except Exception:
            return None
        return []

    @staticmethod
    def _formato_tiene(f, que):
        v = (f or {}).get("vcodec")
        a = (f or {}).get("acodec")
        if que == "imagen":
            return v not in (None, "none")
        if que == "sonido":
            return a not in (None, "none")
        return (v not in (None, "none")) and (a not in (None, "none"))

    def _formatos_resumen(self, formatos, limite=8):
        """Resumen legible de los formatos, para poder diagnosticar de verdad.

        Sin credenciales ni datos del proveedor: solo id, extensión y si lleva
        imagen y/o sonido. Es lo que faltaba para no volver a adivinar.
        """
        trozos = []
        for f in (formatos or [])[:limite]:
            trozos.append(
                "%s (%s, %s)"
                % (
                    f.get("format_id"),
                    f.get("ext") or "?",
                    "imagen y sonido"
                    if self._formato_tiene(f, "ambos")
                    else (
                        "solo imagen"
                        if self._formato_tiene(f, "imagen")
                        else (
                            "solo sonido" if self._formato_tiene(f, "sonido") else "?"
                        )
                    ),
                )
            )
        if len(formatos or []) > limite:
            trozos.append("… y %d más" % (len(formatos) - limite))
        return ", ".join(trozos) or "ninguno"

    def _video_selector(self, url, ruta_ffmpeg):
        """Qué selector de formato usar para el vídeo, y por qué.

        Devuelve (selector, None) si se puede, o (None, mensaje) si no, con el
        motivo concreto. La decisión se toma MIRANDO los formatos que ofrece la
        página, no suponiéndolos:

          · si hay un flujo que ya lleva imagen y sonido → se pide ese. No hace
            falta FFmpeg para nada.
          · si la imagen y el sonido van separados y HAY FFmpeg → se piden los
            dos y se unen (la vía de más calidad, que es la que había antes).
          · si van separados y NO hay FFmpeg → no se puede: la página solo da
            para un vídeo sin sonido, que en una app de música no sirve. Se dice.
          · si solo hay sonido → se dice también.
        """
        formatos = self._formatos_de(url)
        if formatos is None:
            # No se ha podido consultar: se vuelve a la petición de siempre y
            # que el error llegue traducido, como antes.
            return (
                (
                    "bestvideo[ext=mp4][vcodec^=avc1]+bestaudio[ext=m4a]/"
                    "bestvideo[vcodec^=avc1]+bestaudio/"
                    "best[ext=mp4]/best"
                )
                if ruta_ffmpeg
                else ("best[vcodec!=none][acodec!=none]/best[ext=mp4]/best")
            ), None

        hay_combinado = any(self._formato_tiene(f, "ambos") for f in formatos)
        hay_imagen = any(self._formato_tiene(f, "imagen") for f in formatos)
        resumen = self._formatos_resumen(formatos)

        if hay_combinado:
            return ("best[vcodec!=none][acodec!=none]/best[ext=mp4]"), None
        if hay_imagen and ruta_ffmpeg:
            return (
                "bestvideo[ext=mp4]+bestaudio[ext=m4a]/"
                "bestvideo+bestaudio/best[ext=mp4]/best"
            ), None
        if hay_imagen:
            return None, (
                "Esa página ofrece la imagen y el sonido por separado. "
                "Para juntarlos haría falta FFmpeg, que este servidor "
                "no tiene, así que no puedo darte el vídeo con sonido. "
                "El audio sí puedes bajarlo."
            )
        return None, (
            "Esa página no ofrece vídeo descargable: solo sonido. "
            "Formatos que da: %s." % resumen
        )

    def _importar_url_metadatos(self, url, pedir_video):
        """Pregunta a yt-dlp QUÉ hay detrás del enlace, sin descargar nada.

        Es la fase previa a la descarga (equivalente a `extract_info` con
        `download=False`): devuelve título, duración, formato y tamaño si el
        proveedor lo informa. Si el proveedor no da tamaño, se dice —no se
        inventa— y el límite se seguirá comprobando durante la descarga.

        No abre ficheros ni deja temporales: yt-dlp sólo consulta.
        """
        if not self._buscar_yt_dlp():
            return {
                "ok": False,
                "codigo": "SIN_YTDLP",
                "error": _msg("url_sin_ytdlp", self.headers),
            }
        opciones = {
            "quiet": True,
            "no_warnings": True,
            "noprogress": True,
            "socket_timeout": 30,
            "retries": 1,
            "skip_download": True,
        }
        try:
            import yt_dlp

            with yt_dlp.YoutubeDL(opciones) as ydl:
                info = ydl.extract_info(url, download=False)
        except Exception as e:
            return {
                "ok": False,
                "codigo": "METADATOS_FALLIDOS",
                "error": _error_importar(e, para_video=True),
            }
        if not info:
            return {
                "ok": False,
                "codigo": "METADATOS_VACIOS",
                "error": _msg("url_sin_info", self.headers),
            }
        titulo = str(info.get("title") or "").strip()[:200]
        duracion = info.get("duration")
        # El tamaño sólo está si el proveedor lo informa; si no, se dice.
        tam = info.get("filesize") or info.get("filesize_approx")
        if isinstance(tam, (list, tuple)):
            tam = tam[0] if tam else None
        tope = MAX_VIDEO_IMPORTAR if pedir_video else MAX_AUDIO_IMPORTAR
        return {
            "ok": True,
            "titulo": titulo,
            "duracion_s": duracion if isinstance(duracion, (int, float)) else None,
            "formato": str(info.get("ext") or "")[:16],
            "bytes": int(tam) if isinstance(tam, (int, float)) else None,
            "bytes_desconocido": not isinstance(tam, (int, float)),
            "tope_bytes": tope,
            "pasa_tope": bool(isinstance(tam, (int, float)) and tam > tope),
            "dura_demasiado": bool(duracion and duracion > MAX_MINUTOS_IMPORTAR * 60),
        }

    def _importar_url_validar(self, pedir_video):
        """Validaciones comunes a consultar metadatos y a descargar.

        Devuelve (None, url) si todo va bien, o (respuesta_error, None) si no.
        Está en un único sitio a propósito: la consulta de metadatos y la
        descarga tienen que rechazar exactamente lo mismo, o serían dos puertas
        con distintos criterios.
        """
        permitido, motivo = self._importar_url_permitido()
        if not permitido:
            return {"ok": False, "codigo": "SIN_PERMISO", "error": motivo}, None
        p = self._cuerpo()
        url = str(p.get("url", "")).strip()
        if not url:
            return {
                "ok": False,
                "codigo": "URL_VACIA",
                "error": _msg("url_sin_url", self.headers),
            }, None
        if not re.match(r"^https?://", url):
            return {
                "ok": False,
                "codigo": "URL_INVALIDA",
                "error": _msg("url_no_valida", self.headers),
            }, None
        if len(url) > 2048:
            return {
                "ok": False,
                "codigo": "URL_INVALIDA",
                "error": _msg("url_larga", self.headers),
            }, None
        if not self._host_permitido_importador(url):
            return {
                "ok": False,
                "codigo": "DOMINIO_NO_PERMITIDO",
                "error": _msg("url_no_permitida", self.headers),
            }, None
        return None, url

    def _api_identificar(self):
        """Identifica una canción desde un enlace y busca candidatos.

        NO descarga nada. Tres pasos separados, como pide la arquitectura:

          1. validar el enlace (mismas reglas anti-SSRF que el importador);
          2. metadatos de la plataforma de origen (sin credenciales);
          3. candidatos de audio en las fuentes que sí lo tienen.

        Nada se descarga antes de que la persona confirme un candidato.
        """
        permitido, motivo = self._importar_url_permitido()
        if not permitido:
            self._json({"ok": False, "codigo": "SIN_PERMISO", "error": motivo}, 403)
            return
        if _ident is None:
            self._json(
                {
                    "ok": False,
                    "codigo": "SIN_MOTOR",
                    "error": _msg("id_no_disp", self.headers),
                },
                500,
            )
            return
        p = self._cuerpo()
        url = str(p.get("url", "")).strip()
        if not url:
            self._json(
                {
                    "ok": False,
                    "codigo": "URL_VACIA",
                    "error": _msg("url_sin_url", self.headers),
                },
                400,
            )
            return
        if not re.match(r"^https?://", url) or len(url) > 2048:
            self._json(
                {
                    "ok": False,
                    "codigo": "URL_INVALIDA",
                    "error": _msg("url_no_valida", self.headers),
                },
                400,
            )
            return
        plataforma = _ident.plataforma_de_url(url)
        if not plataforma:
            self._json(
                {
                    "ok": False,
                    "codigo": "PLATAFORMA_DESCONOCIDA",
                    "error": _msg("id_no_reconoce", self.headers),
                },
                400,
            )
            return
        capacidades = _ident.CAPACIDADES.get(plataforma, {})
        meta, error = _ident.metadatos_de(url, plataforma)
        if (
            meta
            and not (meta.get("titulo") or "").strip()
            and not capacidades.get("audio")
        ):
            # La plataforma ha RESPONDIDO pero sin título (TikTok, por
            # ejemplo, responde su oEmbed sin `title` en muchos vídeos).
            # Se dice exactamente eso: culpar de ello al contenido privado
            # sería falso y mandaría a la persona a revisar algo que está
            # bien. Sin título no hay nada con lo que buscar coincidencias.
            self._json(
                {
                    "ok": False,
                    "codigo": "SIN_METADATOS",
                    "error": _msg("url_sin_titulo", self.headers)
                    % _ident.NOMBRES.get(plataforma, plataforma),
                    "plataforma": plataforma,
                    "capacidades": capacidades,
                },
                400,
            )
            return
        if not meta:
            # Sin metadatos NO se inventa nada: se dice y se para.
            self._json(
                {
                    "ok": False,
                    "codigo": "SIN_METADATOS",
                    "error": error or "no se pudieron obtener los datos",
                    "plataforma": plataforma,
                    "capacidades": capacidades,
                },
                400,
            )
            return
        # Candidatos: el PRIMERO es el propio enlace cuando la plataforma
        # admite descargarlo (YouTube, SoundCloud…): es la canción que la
        # persona ha pegado, no una aproximación de otra fuente. Después
        # se buscan alternativas, para que «No, siguiente» tenga dónde ir
        # y la ambigüedad se presente de una en una. Los duplicados (el
        # propio enlace encontrado otra vez en la búsqueda) se descartan.
        sin_datos = not (meta.get("titulo") or "").strip()
        propios = []
        if capacidades.get("audio"):
            propios = [
                {
                    "titulo": meta.get("titulo")
                    or "Contenido de " + _ident.NOMBRES.get(plataforma, plataforma),
                    "artista": meta.get("artista") or "",
                    "duracion": meta.get("duracion"),
                    "caratula": meta.get("caratula") or "",
                    "enlace": meta.get("enlace") or url,
                    "fuente": plataforma,
                    "puntuacion": 1.0,
                    # Los datos se completan al importar: la fuente los da al
                    # descargar. Se marca para no prometer lo que aún no se tiene.
                    "metadatos_incompletos": sin_datos,
                }
            ]
        fuentes = [
            f
            for f in ("youtube", "soundcloud")
            if _ident.CAPACIDADES.get(f, {}).get("audio")
        ]
        try:
            limite = max(1, int(p.get("limite") or 5))
        except (TypeError, ValueError):
            limite = 5
        try:
            buscados = _ident.buscar_candidatos(meta, fuentes, limite=limite)
        except Exception:
            buscados = []
        vistos, candidatos = set(), []
        for c in propios + list(buscados or []):
            enlace = (c or {}).get("enlace") or ""
            if not enlace or enlace in vistos:
                continue
            vistos.add(enlace)
            candidatos.append(c)
        candidatos = candidatos[:limite]
        self._json(
            {
                "ok": True,
                "plataforma": plataforma,
                "nombre_plataforma": _ident.NOMBRES.get(plataforma, plataforma),
                "capacidades": capacidades,
                "metadatos": meta,
                "candidatos": candidatos,
                "con_audio_propio": bool(capacidades.get("audio")),
            }
        )

    def _api_importar_url_info(self):
        """Consulta de metadatos SIN descargar. Ver `_importar_url_metadatos`."""
        err, url = self._importar_url_validar(bool(self._cuerpo().get("video")))
        if err:
            self._json(
                err,
                err.get("codigo") == "SIN_PERMISO"
                and 403
                or err.get("codigo") == "DOMINIO_NO_PERMITIDO"
                and 403
                or 400,
            )
            return
        res = self._importar_url_metadatos(url, bool(self._cuerpo().get("video")))
        if not res.get("ok"):
            codigo = res.get("codigo", "")
            http = (
                500
                if codigo in ("SIN_YTDLP", "METADATOS_FALLIDOS", "METADATOS_VACIOS")
                else 400
            )
            self._json(res, http)
            return
        self._json(res)

    def _api_importar_url_cancelar(self):
        """Pide parar un trabajo en curso. Marca el trabajo; el hilo lo ve."""
        ses = self._sesion_actual()
        if not ses:
            self._json({"ok": False, "error": _msg("sin_sesion", self.headers)}, 401)
            return
        job_id = str(self._cuerpo().get("id", "")).strip()
        # El trabajo se busca por id Y por dueño: sin eso, cualquiera podría
        # cancelar la descarga de otro.
        with _JOBS_LOCK:
            j = _JOBS_IMPORTAR.get(job_id)
            if not j or j.get("usuario") != ses.get("usuario"):
                self._json(
                    {"ok": False, "error": _msg("url_trabajo_no_tuyo", self.headers)},
                    404,
                )
                return
            j["cancelar"] = True
            j["estado"] = "cancelado"
            j["progreso"] = "Cancelando…"
        self._json({"ok": True})

    def _api_importar_url(self):
        """Prepara una importación desde URL y devuelve un identificador de trabajo.

        AQUÍ NO SE DESCARGA NADA. Descargar dentro de la petición que la abre
        sería esperar varios minutos sin poder decir nada, porque en una
        respuesta HTTP normal no hay forma de mandar progreso a mitad. Lo que
        hace este endpoint es dejar la descarga andando en segundo plano y
        devolver un identificador; el navegador pregunta después cómo va
        (`/api/importar-url/estado`) y, cuando está listo, recoge el audio
        (`/api/importar-url/archivo`).

        EL FORMATO ES `.m4a` Y SE PIDE TAL CUAL, SIN CONVERTIR. Convertir a MP3
        necesita ffmpeg, que no está instalado en esta máquina. yt-dlp sí
        puede DESCARGAR el audio sin ffmpeg, pero no puede TRANSFORMARLO: son
        dos cosas distintas y aquí solo hace falta la primera. El `.m4a` (AAC)
        lo decodifican de serie Safari, iOS, Chrome y Android, que es donde se
        usa MDS, y además ocupa menos que un MP3 de la misma calidad.
        """
        permitido, motivo = self._importar_url_permitido()
        if not permitido:
            self._json({"ok": False, "codigo": "SIN_PERMISO", "error": motivo}, 403)
            return

        p = self._cuerpo()
        url = str(p.get("url", "")).strip()
        # `video` pide el vídeo completo (imagen + sonido), no solo el audio.
        # Llega aquí con esa marca solo quien lo pida expresamente; el resto
        # del flujo es idéntico al de audio.
        pedir_video = bool(p.get("video"))
        if not url:
            self._json(
                {
                    "ok": False,
                    "codigo": "URL_VACIA",
                    "error": _msg("url_sin_url", self.headers),
                },
                400,
            )
            return
        if not re.match(r"^https?://", url):
            self._json(
                {
                    "ok": False,
                    "codigo": "URL_INVALIDA",
                    "error": _msg("url_no_valida", self.headers),
                },
                400,
            )
            return
        if len(url) > 2048:
            self._json(
                {
                    "ok": False,
                    "codigo": "URL_INVALIDA",
                    "error": _msg("url_larga", self.headers),
                },
                400,
            )
            return
        if not self._host_permitido_importador(url):
            self._json(
                {
                    "ok": False,
                    "codigo": "DOMINIO_NO_PERMITIDO",
                    "error": _msg("url_no_permitida", self.headers),
                },
                403,
            )
            return

        # ffmpeg NO es obligatorio (ver la nota del docstring). Solo se
        # comprueba yt-dlp, que es el que hace el trabajo de verdad.
        if not self._buscar_yt_dlp():
            self._json(
                {
                    "ok": False,
                    "codigo": "SIN_YTDLP",
                    "error": _msg("url_sin_ytdlp", self.headers),
                },
                500,
            )
            return

        _jobs_limpiar()
        temp_dir = tempfile.mkdtemp(prefix="mds_import_")
        job_id = secrets.token_hex(8)
        trabajo = {
            "id": job_id,
            "url": url,
            "dir": temp_dir,
            "estado": "descargando",
            "progreso": "Preparando la descarga…",
            "pct": 0,
            "titulo": "",
            "duracion": None,
            "archivo": None,
            "bytes": 0,
            "extension": "mp4" if pedir_video else "m4a",
            "video": pedir_video,
            "error": None,
            "usuario": self._sesion_actual().get("usuario", ""),
            "creado": time.time(),
            "latido": time.time(),
        }
        with _JOBS_LOCK:
            _JOBS_IMPORTAR[job_id] = trabajo

        # Hilo aparte: la descarga tarda y no puede bloquear al servidor.
        threading.Thread(
            target=self._descargar_trabajo,
            args=(job_id, url, temp_dir, pedir_video),
            daemon=True,
        ).start()
        self._json({"ok": True, "trabajo": job_id})

    def _descargar_trabajo(self, job_id, url, temp_dir, pedir_video=False):
        """Descarga el audio (o el vídeo completo) en segundo plano y anota
        cómo va en el trabajo."""

        def anotar(**campos):
            # El latido viaja en cada anotación: es la señal de que el
            # trabajador sigue vivo. `_jobs_limpiar` lo usa para retirar los
            # trabajos abandonados sin llevarse por delante una descarga larga
            # que va callada un rato.
            with _JOBS_LOCK:
                j = _JOBS_IMPORTAR.get(job_id)
                if j:
                    j.update(campos)
                    j["latido"] = time.time()

        # Tope de tamaño que se hace cumplir DURANTE la descarga. Antes sólo se
        # comprobaba al final, así que un enlace que anuncia poco y entrega
        # mucho llenaba el disco antes de ser rechazado.
        tope_bytes = MAX_VIDEO_IMPORTAR if pedir_video else MAX_AUDIO_IMPORTAR

        def debe_cancelar():
            """¿Ha pedido el usuario parar? Se consulta el trabajo, no el
            navegador: cancelar en otra pestaña también vale."""
            with _JOBS_LOCK:
                j = _JOBS_IMPORTAR.get(job_id)
                return bool(j and j.get("cancelar"))

        def hook(d):
            """Lo que dice yt-dlp sobre lo descargado. Esto es progreso REAL.

            Además de informar, aquí se hacen cumplir las dos cosas que sólo se
            pueden comprobar MIENTRAS se descarga (comprobarlas al final deja
            el disco lleno antes de rechazar nada):

            · el tope de tamaño real: si lo que baja pasa del límite, se corta
              la descarga en el acto;
            · la cancelación: si el usuario pulsó cancelar, se corta igual.

            Cortar se hace lanzando una excepción: yt-dlp la propaga y aborta
            la descarga, así que el proceso no se queda huérfano.
            """
            # Latido: aunque un tramo no informe del progreso, el trabajador
            # sigue vivo y `_jobs_limpiar` no debe llevárselo.
            anotar(latido=time.time())
            if debe_cancelar():
                raise ErrorImportar("Importación cancelada.")
            if d.get("status") == "downloading":
                hechos = d.get("downloaded_bytes") or 0
                if hechos > tope_bytes:
                    raise ErrorImportar(
                        "La descarga pasa de %.0f MB y el tope son %d MB. "
                        "Se ha detenido sin dejar el fichero entero."
                        % (hechos / 1048576.0, tope_bytes // (1024 * 1024))
                    )
                total = d.get("total_bytes") or d.get("total_bytes_estimate") or 0
                vel = d.get("speed") or 0
                if total:
                    pct = int(min(99, hechos * 100 / total))
                    msg = "Descargando… %d%% (%.1f MB de %.1f MB)" % (
                        pct,
                        hechos / 1048576.0,
                        total / 1048576.0,
                    )
                else:
                    pct = 0
                    msg = "Descargando… %.1f MB" % (hechos / 1048576.0)
                if vel:
                    msg += " — %.1f MB/s" % (vel / 1048576.0)
                anotar(progreso=msg, pct=pct, bytes=hechos)
            elif d.get("status") == "finished":
                anotar(progreso="Descargado. Comprobando el audio…", pct=99)

        # FFmpeg: hace falta para VÍDEO, nunca para audio. En el Mac lo trae
        # `imageio-ffmpeg`; en la Raspberry NO está en el contenedor.
        ruta_ffmpeg = self._ruta_ffmpeg()

        # El selector de formato, decido MIRANDO los formatos que la página
        # ofrece de verdad (`_video_selector`).
        #
        # Antes se elegía a ciegas y el fallo era mudo: si la página no tenía
        # ningún flujo combinado, yt-dlp respondía «Requested format is not
        # available» y el usuario leía «De esa página no se ha podido sacar
        # ningún audio», que no tenía nada que ver con lo que pasaba. Las tres
        # cadenas que se probaban (combinado, `best[ext=mp4]` y `best`) fallan
        # TODAS cuando la imagen y el sonido van separados: solo `bestvideo` y
        # `bestaudio` funcionan, y hacen falta ffmpeg para unirlos.
        if pedir_video:
            selector, motivo = self._video_selector(url, ruta_ffmpeg)
            if selector is None:
                # No se puede dar el vídeo. Se deja anotado en el trabajo (con
                # su temporal retirado) y se acaba: así el usuario lee el motivo
                # en la interfaz en vez de quedarse con una descarga colgada.
                shutil.rmtree(temp_dir, ignore_errors=True)
                anotar(estado="error", progreso=motivo, error=motivo, dir=None)
                return
            formato_video = selector
        else:
            formato_video = None

        opciones = {
            # Se prefiere .m4a porque es el único formato de audio que
            # decodifican bien todos los navegadores donde se usa MDS: Safari
            # no reproduce WebM/Opus de forma fiable, y el .m4a además pesa
            # menos que un MP3 equivalente.
            #
            # La cadena es `ext=m4a` y NUNCA `m4a` a secas: entre corchetes va
            # un filtro (`[ext=m4a]`), no un nombre. Con `bestaudio[m4a]`
            # yt-dlp responde "Invalid filter specification" y no descarga
            # nada. El 140 es el identificador normal de audio en m4a; detrás
            # queda `bestaudio`, para cuando una plataforma solo ofrezca otro
            # formato: mejor devolver un audio que devolver un error.
            "format": (
                formato_video if pedir_video else "bestaudio[ext=m4a]/140/bestaudio"
            ),
            "outtmpl": os.path.join(temp_dir, "audio.%(ext)s"),
            "restrictfilenames": True,
            "noplaylist": True,
            "quiet": True,
            "no_warnings": True,
            "noprogress": True,
            "socket_timeout": 30,
            # Reintentos: los de yt-dlp (reintenta el fragmento que falló) y los
            # de la propia descarga (más abajo, con reanudación del `.part`).
            "retries": 10,
            "fragment_retries": 10,
            # DESCARGAR POR FRAGMENTOS de 10 MB. Es el arreglo de fondo de las
            # descargas grandes: el contenedor de OuiHeberg corta las
            # conexiones largas en torno a 100 MB (comprobado: un vídeo de
            # 94 MB y otro de 99 MB fallaron allí y el mismo de 257 MBse
            # descargó entero en local). YouTube admite rangos, así que con
            # fragmentos de 10 MB NINGUNA conexión se acerca a ese techo y un
            # corte solo pierde un fragmento, que se reintenta solo.
            # Sin fragmentos, la descarga iba en una sola conexión y al pasar
            # del límite se perdía todo el trabajo.
            "http_chunk_size": 10 * 1024 * 1024,
            "progress_hooks": [hook],
            # Unir el vídeo y el audio, y dónde está el FFmpeg que lo hace.
            # Solo cuando HAY FFmpeg: pedirlo sin él es pedirle a yt-dlp que
            # falle (era el fallo del botón de Vídeo en la Raspberry).
            **(
                {"merge_output_format": "mp4", "ffmpeg_location": ruta_ffmpeg}
                if (pedir_video and ruta_ffmpeg)
                else {}
            ),
            # SIN postprocessors de audio, a propósito. `FFmpegExtractAudio`
            # convertiría a MP3 y no hace falta: el navegador decodifica el
            # .m4a tal cual.
        }
        # REANUDACIÓN: si la conexión se corta (red del contenedor, límite de
        # tamaño, corte puntual), yt-dlp deja el `.part` en disco y la siguiente
        # vuelta SIGUE desde donde se quedó en lugar de empezar de cero. Hasta
        # ahora un corte perdía el trabajo entero y el usuario leía un error
        # genérico. `continuedl` es el comportamiento por defecto de yt-dlp;
        # lo que faltaba era volver a llamarlo.
        # El try envuelve TAMBIÉN la descarga, no solo el procesado. Antes el
        # bucle quedaba fuera: el tope de tamaño y la cancelación (que se
        # cortan lanzando una excepción desde el gancho de progreso) salían de
        # la función sin que nadie las recogiera, y el trabajo se quedaba en
        # «descargando» para siempre con su temporal en disco. Con el try
        # aquí, cualquier excepción acaba en el estado que corresponde y
        # limpia.
        try:
            INTENTOS_DESCARGA = 3
            info = None
            for vuelta in range(1, INTENTOS_DESCARGA + 1):
                try:
                    import yt_dlp

                    with yt_dlp.YoutubeDL(opciones) as ydl:
                        info = ydl.extract_info(url, download=True)
                    break
                except ErrorImportar:
                    # Cancelación y tope de tamaño: son decisiones, no fallos de red.
                    raise
                except Exception as e:
                    if vuelta >= INTENTOS_DESCARGA or debe_cancelar():
                        raise
                    anotar(
                        progreso="Descarga cortada. Reanudando (intento %d de %d)…"
                        % (vuelta + 1, INTENTOS_DESCARGA)
                    )
                    _importar_error_tecnico(url, e, job_id)
                    time.sleep(2)
            if not info:
                raise ErrorImportar("La plataforma no ha devuelto datos del vídeo.")

            titulo = str(info.get("title") or "").strip()
            duracion = info.get("duration")

            salida = None
            candidatos = []
            for raiz, _d, files in os.walk(temp_dir):
                for f in files:
                    if f.lower().endswith(
                        (".m4a", ".mp4", ".webm", ".opus", ".ogg", ".mp3")
                    ):
                        candidatos.append(os.path.join(raiz, f))
            if candidatos:
                # Cuando se pide vídeo, yt-dlp baja los flujos por separado y
                # deja intermedios (p. ej. `audio.f140.m4a` y `audio.f616.mp4`)
                # ANTES de fusionarlos en `audio.mp4`. Si se coge el primero que
                # aparece se entrega el audio suelto como si fuera el vídeo
                # completo (que es justo el fallo que trajo la incidencia):
                # primero se busca el archivo final exacto y, si no, el mayor.
                exacto = os.path.join(temp_dir, "audio.mp4")
                if pedir_video and os.path.exists(exacto):
                    salida = exacto
                else:
                    salida = max(candidatos, key=lambda c: os.path.getsize(c))
            if not salida:
                raise ErrorImportar("La descarga no ha producido ningún archivo.")

            tam = os.path.getsize(salida)
            # Los topes se comprueban DESPUÉS de descargar, porque yt-dlp solo
            # los aplica si se le dan en bytes y la duración no se sabe hasta
            # que ya ha llegado. Se limpian los temporales en cualquiera de los
            # dos casos, así que no se queda nada a medias.
            if duracion and duracion > MAX_MINUTOS_IMPORTAR * 60:
                raise ErrorImportar(
                    "Ese vídeo dura %.0f minutos y el tope son %d. Usa un "
                    "enlace más corto." % (duracion / 60.0, MAX_MINUTOS_IMPORTAR)
                )
            tope = MAX_VIDEO_IMPORTAR if pedir_video else MAX_AUDIO_IMPORTAR
            if tam > tope:
                raise ErrorImportar(
                    "Ese archivo ocupa %.0f MB y el tope son %d MB. Usa un "
                    "enlace más corto." % (tam / 1048576.0, tope // (1024 * 1024))
                )

            ext = os.path.splitext(salida)[1].lower().lstrip(".") or "m4a"

            # Validación de pistas: solo para vídeo. Un MP4 que contenga
            # únicamente audio NO es un vídeo completo, y entregarlo como tal
            # es el fallo exacto que trajo la incidencia (FFmpeg detectaba
            # `Stream #0:0: Audio` y nada más, con `major_brand: dash`).
            if pedir_video:
                ff = self._ruta_ffmpeg()
                tiene_v, tiene_a = self._pistas_de(salida, ff)
                if tiene_v is False or tiene_a is False:
                    # FFmpeg pudo leer el archivo y NO encontró las pistas
                    # necesarias: el archivo no sirve como vídeo.
                    shutil.rmtree(temp_dir, ignore_errors=True)
                    falta = []
                    if tiene_v is False:
                        falta.append("pista de vídeo")
                    if tiene_a is False:
                        falta.append("pista de audio")
                    msg = (
                        "La plataforma no ha entregado un vídeo completo "
                        "(falta la %s). Prueba de nuevo o usa otro enlace."
                        % " y la ".join(falta)
                    )
                    anotar(estado="error", progreso=msg, error=msg, dir=None)
                    return
                # Si FFmpeg no pudo comprobarlo (sin FFmpeg), no se bloquea:
                # el archivo llega tal cual, como ya pasaba con el audio.

            anotar(
                estado="listo",
                progreso="Audio listo.",
                pct=100,
                titulo=titulo,
                duracion=duracion,
                archivo=salida,
                bytes=tam,
                extension=ext,
            )
        except Exception as e:
            # Si quien llamó pidió cancelar, esto NO es un fallo: es lo que se
            # quería. Antes caía aquí como cualquier error y el usuario veía
            # «No se ha podido obtener el audio de esa página.» después de
            # haber cancelado él mismo.
            cancelado = debe_cancelar()
            msg = (
                "Importación cancelada."
                if cancelado
                else _error_importar(e, para_video=pedir_video)
            )
            # Detalle TÉCNICO para diagnosticar sin adivinar la próxima vez:
            # qué selector se pidió, qué extractor respondió, qué formatos
            # había y qué dijo yt-dlp. Sin credenciales ni datos del proveedor.
            # No se enseña en la interfaz (queda en el trabajo), pero es justo
            # lo que faltó para encontrar este fallo y no estaba disponible.
            detalle = ""
            if not cancelado:
                try:
                    _fmt = ""
                    if isinstance(info, dict):
                        _fmt = self._formatos_resumen(info.get("formats") or [])
                    detalle = (
                        "selector: %s · extractor: %s · formatos: %s · "
                        "yt-dlp: %s"
                        % (
                            opciones.get("format", "?"),
                            (
                                info.get("extractor_key")
                                if isinstance(info, dict)
                                else "?"
                            ),
                            _fmt or "ninguno",
                            str(e)[:200],
                        )
                    )
                except Exception:
                    detalle = str(e)[:200]
            # El temporal se va siempre: o sale el audio, o no queda rastro.
            shutil.rmtree(temp_dir, ignore_errors=True)
            anotar(
                estado="cancelado" if cancelado else "error",
                progreso=msg,
                error=msg,
                dir=None,
                **({"detalle": detalle} if detalle else {}),
            )

    def _job_importar(self):
        """El trabajo pedido en la query, o None si no hay o no es válido."""
        q = urllib.parse.urlparse(self.path).query
        job_id = (urllib.parse.parse_qs(q).get("trabajo") or [""])[0]
        if not re.match(r"^[0-9a-f]{16}$", job_id or ""):
            return None
        with _JOBS_LOCK:
            return _JOBS_IMPORTAR.get(job_id)

    def _api_importar_url_estado(self):
        """Cómo va la descarga. Esto es lo que el navegador pregunta en bucle."""
        permitido, motivo = self._importar_url_permitido()
        if not permitido:
            self._json({"ok": False, "codigo": "SIN_PERMISO", "error": motivo}, 403)
            return
        _jobs_limpiar()
        job = self._job_importar()
        if not job:
            self._json(
                {
                    "ok": False,
                    "codigo": "TRABAJO_NO_EXISTE",
                    "error": _msg("url_trabajo_no", self.headers),
                },
                404,
            )
            return
        self._json(
            {
                "ok": True,
                "trabajo": job["id"],
                "estado": job["estado"],
                "progreso": job.get("progreso", ""),
                "pct": job.get("pct", 0),
                "titulo": job.get("titulo", ""),
                "duracion": job.get("duracion"),
                "bytes": job.get("bytes", 0),
                "extension": job.get("extension", "m4a"),
                "error": job.get("error"),
            }
        )

    def _api_importar_url_archivo(self):
        """Entrega el audio ya descargado, en bruto, y borra el temporal."""
        permitido, motivo = self._importar_url_permitido()
        if not permitido:
            self._json({"ok": False, "codigo": "SIN_PERMISO", "error": motivo}, 403)
            return
        _jobs_limpiar()
        job = self._job_importar()
        if not job:
            self._json(
                {
                    "ok": False,
                    "codigo": "TRABAJO_NO_EXISTE",
                    "error": _msg("url_trabajo_no", self.headers),
                },
                404,
            )
            return
        if job.get("estado") == "entregado":
            self._json(
                {
                    "ok": False,
                    "codigo": "AUDIO_YA_ENTREGADO",
                    "error": _msg("url_audio_antes", self.headers),
                },
                410,
            )
            return
        if job.get("estado") != "listo" or not job.get("archivo"):
            self._json(
                {
                    "ok": False,
                    "codigo": "AUDIO_NO_LISTO",
                    "error": job.get("error") or "El audio todavía no está listo.",
                },
                409 if job.get("estado") != "error" else 400,
            )
            return
        try:
            with open(job["archivo"], "rb") as f:
                cuerpo = f.read()
        except OSError:
            self._json(
                {
                    "ok": False,
                    "codigo": "SIN_ARCHIVO",
                    "error": _msg("url_archivo_no", self.headers),
                },
                410,
            )
            return

        if job.get("video"):
            ctipo = {
                "mp4": "video/mp4",
                "webm": "video/webm",
                "mkv": "video/x-matroska",
            }.get(job.get("extension", "mp4"), "video/mp4")
        else:
            ctipo = {
                "m4a": "audio/mp4",
                "mp4": "audio/mp4",
                "webm": "audio/webm",
                "opus": "audio/ogg",
                "ogg": "audio/ogg",
                "mp3": "audio/mpeg",
            }.get(job.get("extension", "m4a"), "audio/mp4")
        self.send_response(200)
        self.send_header("Content-Type", ctipo)
        self.send_header("Content-Length", str(len(cuerpo)))
        self.send_header("Cache-Control", "no-store")
        # El título va en una cabecera y no en el JSON: así el cuerpo puede
        # ser el archivo en crudo, sin codificar en base64 (que añadiría un
        # tercio de peso y lo mantendría dos veces en memoria).
        self.send_header(
            "X-MDS-Titulo", urllib.parse.quote((job.get("titulo") or "audio")[:200])
        )
        self.send_header("X-MDS-Duracion", str(job.get("duracion") or 0))
        self.send_header("X-MDS-Extension", job.get("extension", "m4a"))
        self.end_headers()
        try:
            self.wfile.write(cuerpo)
        except (BrokenPipeError, ConnectionResetError):
            # Cerraron la pestaña: no es un fallo del servidor.
            pass

        # El audio ya está en el navegador, así que el temporal puede irse.
        if job.get("dir"):
            shutil.rmtree(job["dir"], ignore_errors=True)
        with _JOBS_LOCK:
            j = _JOBS_IMPORTAR.get(job["id"])
            if j:
                j["archivo"] = None
                j["dir"] = None
                j["estado"] = "entregado"

    def _importar_url_permitido(self):
        """¿Puede este usuario usar el importador de URL?

        Con `importar_url_solo_admin` en `True` (en la configuración), solo el
        administrador. Apagado —que es como está ahora— cualquiera con sesión,
        que es lo que hace falta para poder probarlo en privado.

        La comprobación va AQUÍ y no en el botón del navegador a propósito:
        esconder un botón no restringe nada, porque el endpoint seguiría
        answering. Lo que manda es esta línea.
        """
        if not self._sesion_actual():
            return False, "Sesión requerida."
        if config_leer().get("importar_url_solo_admin"):
            ses = self._sesion_actual()
            if not ses or ses.get("rol") != "admin":
                return False, "Esta herramienta está reservada al administrador."
        return True, ""

    @staticmethod
    def _buscar_yt_dlp():
        """Ruta del ejecutable yt-dlp, o None si no está en esta máquina.

        OJO: esto encontraba SOLO el ejecutable, pero el motor se usa como
        MÓDULO de Python (`import yt_dlp`). Con el motor disponible solo como
        módulo —que es el caso si se deja copiado junto al código, en la
        carpeta compartida— la app decía «no tiene yt-dlp» y no dejaba
        importar nada, aunque el motor estuviera ahí y funcionando.

        Ahora se comprueba lo que de verdad se usa: que el módulo se pueda
        importar con el intérprete del servicio. El ejecutable sigue valiendo
        como segunda señal.
        """
        # 1) Lo que de verdad se usa: el módulo, con el intérprete del servicio.
        try:
            import importlib.util as _ilu

            if _ilu.find_spec("yt_dlp") is not None:
                return "modulo"
        except Exception:
            pass
        # 2) El ejecutable, por si algún día se usa por ahí.
        import shutil as _sh

        p = _sh.which("yt-dlp")
        if p:
            return p
        for r in (
            "/usr/local/bin/yt-dlp",
            "/usr/bin/yt-dlp",
            "/opt/homebrew/bin/yt-dlp",
        ):
            if os.path.isfile(r) and os.access(r, os.X_OK):
                return r
        return None

    @staticmethod
    def _buscar_ffmpeg():
        """Ruta de ffmpeg si lo hay, o None.

        NO es obligatorio para importar: solo se usa si algún día se quiere
        ofrecer MP3, que es la conversión que ffmpeg haría. Está aquí para poder
        decir con certeza si está o no, en lugar de suponerlo.
        """
        import shutil as _sh

        return _sh.which("ffmpeg") or _sh.which("ffprobe")

    # ---------- APIs de administración (solo rol admin) ----------
    def _requiere_admin(self):
        ses = self._sesion_actual()
        return bool(ses and ses["rol"] == "admin")

    # ---------- Prueba gratuita caducada: no puede usar la app ----------
    def _bloqueado_por_prueba(self):
        """True si este usuario es free y ya se le acabaron los días.

        Sin esto, un usuario con la prueba caducada seguía trabajando igual:
        solo le salía un aviso. Ahora el servidor le cierra la puerta, que es
        lo que hace falta para que la prueba signifique algo.
        Se puede desactivar con 'permitir_trabajo' en la configuración, por si
        en algún momento compensa ser Flexible.

        Vale para las cuentas de usuario y contraseña y también para las
        creadas por correo: en las segundas la fecha de caducidad vive en el
        registro de la prueba, y da igual que entren con código o con
        contraseña.
        """
        ses = self._sesion_actual()
        if not ses or ses["rol"] != "free":
            return False
        cfg = config_leer()
        if cfg.get("permitir_trabajo"):
            return False
        u = next(
            (x for x in usuarios_leer() if x.get("id") == ses.get("usuario_id")), None
        )
        if u:
            if u.get("estado") == "bloqueado":
                return False
            # Sin registro (prueba anónima desde el navegador) no se bloquea:
            # el control lo lleva el navegador, porque el servidor no sabe
            # quién es.
            return trial_restante(u, int(cfg.get("dias_prueba", 7) or 7)) <= 0
        f = (_free_leer().get("usuarios") or {}).get(ses.get("usuario_id") or "")
        if not f or f.get("estado") == "bloqueado":
            return False
        caduca = float(f.get("caduca_ts") or 0)
        return bool(caduca) and time.time() >= caduca

    def _api_admin_uso(self):
        if not self._requiere_admin():
            self._json({"ok": False, "error": _msg("solo_admin", self.headers)}, 403)
            return
        lineas = uso_leer()
        por = {}
        fallos = 0
        for l in lineas:
            por[l["proveedor"]] = por.get(l["proveedor"], 0) + 1
            if not l["ok"]:
                fallos += 1
        # Incidencias AGRUPADAS por causa (fuente + clase + motivo): el
        # administrador ve «Groq · auth · 12 veces, la última hace 3 min»,
        # no doce avisos iguales. Solo las últimas 24 h.
        desde = time.time() - 24 * 3600
        grupos = {}
        for l in lineas:
            if l.get("ok"):
                continue
            estado = IA_FUENTES_ESTADO.get(l.get("proveedor", "")) or {}
            clase = estado.get("clase") or "sin-clasificar"
            clave = (l.get("proveedor", "?"), clase, (l.get("error") or "")[:80])
            g = grupos.setdefault(
                clave,
                {
                    "proveedor": l.get("proveedor", "?"),
                    "clase": clase,
                    "motivo": (l.get("error") or "")[:120],
                    "veces": 0,
                    "ultima": "",
                },
            )
            g["veces"] += 1
            g["ultima"] = l.get("ts", "")
        agrupados = sorted(grupos.values(), key=lambda g: -g["veces"])[:8]
        fuentes = [
            ia_estado(f)
            for f in (
                "groq",
                "vireonix",
                "freellmapi",
                "nvidia",
                "runcomputer",
                "freeinference",
                "opencode",
            )
        ]
        for f in fuentes:
            f["credencial"] = (
                "presente"
                if (
                    f["fuente"] == "groq"
                    and _clave_groq_hay()
                    or f["fuente"] == "freellmapi"
                    and bool(ia_freellmapi_token())
                    or f["fuente"] == "nvidia"
                    and _clave_nvidia_hay()
                    or f["fuente"] == "runcomputer"
                    and _clave_runcomputer_hay()
                    or f["fuente"] == "freeinference"
                    and _clave_freeinference_hay()
                    or f["fuente"] in ("vireonix", "opencode")
                )
                else "ausente"
            )
            f["apagada"] = f["fuente"] in ia_fuentes_off()
        self._json(
            {
                "ok": True,
                "total": len(lineas),
                "por_proveedor": por,
                "fallos": fallos,
                "ultimas": lineas[-15:][::-1],
                "fuentes": fuentes,
                "agrupados": agrupados,
            }
        )

    def _api_admin_ia_fuentes(self):
        """Estado de salud de cada fuente: pausa, clase, motivo, cuándo
        vuelve a participar, credencial presente (NUNCA su valor) y fecha
        de la última comprobación. Solo administrador."""
        if not self._requiere_admin():
            self._json({"ok": False, "error": _msg("solo_admin", self.headers)}, 403)
            return
        fuentes = []
        for fuente in (
            "groq",
            "vireonix",
            "freellmapi",
            "nvidia",
            "runcomputer",
            "freeinference",
            "opencode",
        ):
            estado = ia_estado(fuente)
            estado["credencial"] = (
                "presente"
                if (fuente == "groq" and _clave_groq_hay())
                or (fuente == "freellmapi" and bool(ia_freellmapi_token()))
                or (fuente == "nvidia" and _clave_nvidia_hay())
                or (fuente == "runcomputer" and _clave_runcomputer_hay())
                or (fuente == "freeinference" and _clave_freeinference_hay())
                else "ausente"
                if fuente
                in (
                    "groq",
                    "freellmapi",
                    "nvidia",
                    "runcomputer",
                    "freeinference",
                )
                else "no-aplica"
            )
            estado["apagada"] = fuente in ia_fuentes_off()
            if fuente == "opencode":
                desc = descubrir_opencode(cabeceras=self.headers)
                estado["catalogo"] = {
                    "ok": desc.get("ok", False),
                    "modelos": len(desc.get("modelos", [])),
                    "origen": desc.get("origen", ""),
                    "error": (desc.get("error") or "")[:120],
                }
                estado["credencial"] = "no-aplica"
            fuentes.append(estado)
        self._json(
            {
                "ok": True,
                "fuentes": fuentes,
                "pausas_configuradas": _ia_pausas_config(),
                "url_freellmapi": ia_freellmapi_base(),
            }
        )

    def _api_admin_sistema_diagnostico(self):
        """GET /api/admin/sistema/diagnostico — el entorno, con pruebas reales.

        Solo administrador y SOLO LECTURA. En OuiHeberg no hay shell, así que
        estas comprobaciones son la forma de ver de verdad qué hay instalado:
        versiones, binarios, disco, Node, OpenCode y el router.
        """
        if not self._requiere_admin():
            self._json({"ok": False, "error": _msg("solo_admin", self.headers)}, 403)
            return
        d = diagnostico_entorno(cabeceras=self.headers)
        d["ok"] = True
        d["opencode_detalle"] = diagnostico_opencode_detalle()
        self._json(d)

    def _api_admin_ia_comprobar(self):
        """Comprobación de coste cero de una credencial (Groq y NVIDIA:
        GET /models con la clave; FreeLLMAPI: GET /models local). No
        genera inferencia ni gasta tokens. Solo administrador."""
        if not self._requiere_admin():
            self._json({"ok": False, "error": _msg("solo_admin", self.headers)}, 403)
            return
        fuente = str((self._cuerpo().get("fuente") or "")).strip().lower()
        if fuente not in (
            "groq",
            "freellmapi",
            "nvidia",
            "runcomputer",
            "freeinference",
        ):
            self._json(
                {
                    "ok": False,
                    "error": _msg("ad_fuente_sin", self.headers) + (fuente or "?"),
                },
                400,
            )
            return
        ok, clase, motivo = ia_comprobar_credencial(fuente)
        self._json(
            {
                "ok": ok,
                "fuente": fuente,
                "clase": clase,
                "motivo": motivo,
                "estado": ia_estado(fuente),
            }
        )

    def _api_admin_ia_groq_clave(self):
        """Sustitución SEGURA de la clave de Groq por el administrador.

        La clave llega por el cuerpo del POST (nunca por URL ni log), se
        guarda con permisos 0600 en ia_groq.key (el mismo sitio de siempre)
        y queda prohibido devolverla. Si la clave nueva no vale, el
        cortacircuito lo clasifica en la siguiente llamada o con
        /api/admin/ia/comprobar; el mecanismo no inventa claves."""
        if not self._requiere_admin():
            self._json({"ok": False, "error": _msg("solo_admin", self.headers)}, 403)
            return
        clave = str((self._cuerpo().get("clave") or "")).strip()
        if not (20 <= len(clave) <= 200):
            self._json({"ok": False, "error": _msg("ad_clave_tam", self.headers)}, 400)
            return
        ruta = ARCHIVO_IA_GROQ
        try:
            vieja = ""
            with open(ruta, "r", encoding="utf-8") as f:
                vieja = f.read().strip()
            if vieja == clave:
                self._json(
                    {"ok": False, "error": _msg("ad_clave_ya", self.headers)}, 400
                )
                return
            fd = os.open(ruta, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
            with os.fdopen(fd, "w", encoding="utf-8") as f:
                f.write(clave + "\n")
            os.chmod(ruta, 0o600)
        except OSError as e:
            self._json(
                {
                    "ok": False,
                    "error": _msg("ad_no_guardar2", self.headers) + str(e)[:120],
                },
                500,
            )
            return
        # la clave cambió: la fuente vuelve a participar desde ya
        IA_FUENTES_ESTADO.pop("groq", None)
        self._json(
            {
                "ok": True,
                "guardada": True,
                "nota": "compruébala con /api/admin/ia/comprobar (coste cero)",
            }
        )

    def _api_admin_errores(self):
        if not self._requiere_admin():
            self._json({"ok": False, "error": _msg("solo_admin", self.headers)}, 403)
            return
        todo = uso_leer()
        # Con cuerpo vacío es la lectura de siempre. Con `accion` el admin
        # borra: `borrar` quita UN mensaje (por su índice absoluto en el
        # fichero, que es como lo devolvimos) y `borrar_todo` limpia los
        # mensajes de error. Los registros de llamadas correctas del uso de
        # IA NO se tocan: de ahí salen los totales de «Uso de IA», que son
        # otra cosa y no se pierden por limpiar errores.
        p = self._cuerpo()
        accion = str(p.get("accion", "") or "").strip().lower()
        if accion in ("borrar", "borrar_todo"):
            if accion == "borrar":
                try:
                    idx = int(p.get("id", -1))
                except (TypeError, ValueError):
                    idx = -1
                if not (0 <= idx < len(todo)) or todo[idx].get("ok", True):
                    self._json(
                        {"ok": False, "error": _msg("ad_indice", self.headers)}, 400
                    )
                    return
                queda = [l for i, l in enumerate(todo) if i != idx]
            else:
                queda = [l for l in todo if l.get("ok", True)]
            if uso_reescribir(queda):
                todo = uso_leer()
            else:
                self._json(
                    {"ok": False, "error": _msg("ad_registro", self.headers)}, 500
                )
                return
        # Cada error lleva su índice ABSOLUTO en el fichero: es lo que la
        # pantalla envía de vuelta para borrar UNO (y no otro parecido).
        errores_con_idx = [dict(l, idx=i) for i, l in enumerate(todo) if not l["ok"]]
        self._json(
            {
                "ok": True,
                "total": len(errores_con_idx),
                "errores": errores_con_idx[-30:][::-1],
            }
        )

    def _api_admin_claves_listar(self):
        if not self._requiere_admin():
            self._json({"ok": False, "error": _msg("solo_admin", self.headers)}, 403)
            return
        # Solo la pista (últimos 4): la clave ya no existe en el servidor.
        lista = []
        for c in claves_pro_leer():
            copia = dict(c)
            copia.pop("clave_hash", None)
            copia["clave"] = _clave_para_mostrar(c)
            lista.append(copia)
        self._json({"ok": True, "claves": lista})

    def _api_admin_claves_crear(self):
        if not self._requiere_admin():
            self._json({"ok": False, "error": _msg("solo_admin", self.headers)}, 403)
            return
        p = self._cuerpo()
        nota = str(p.get("nota", "")).strip()[:80]
        clave = "MDS-" + secrets.token_hex(8).upper()
        lista = claves_pro_leer()
        lista.append(
            {
                "clave": None,
                "clave_hash": _hash_secreto(clave),
                "clave_pista": _pista_clave(clave),
                "nota": nota,
                "creada": time.strftime("%Y-%m-%d %H:%M:%S"),
                "activa": True,
            }
        )
        claves_pro_guardar(lista)
        self._json({"ok": True, "clave": clave})

    def _api_admin_claves_revocar(self):
        if not self._requiere_admin():
            self._json({"ok": False, "error": _msg("solo_admin", self.headers)}, 403)
            return
        p = self._cuerpo()
        clave = str(p.get("clave", "")).strip()
        lista = claves_pro_leer()
        """Revoca también la que esté ligada a un dispositivo.

        Antes solo ponía `activa: false` en la vía manual y **no** revocaba
        ninguna de la vía en línea: el admin revocaba una clave de `claves_pro`
        y la otra seguía activando dispositivos que no fueran el suyo. Con este
        buscador la revocación alcanza a las dos, y dice cuál ha tocado.
        """
        lista = claves_pro_leer()
        for c in lista:
            if _registro_clave_coincide(c, clave) or _registro_clave_es_pista(c, clave):
                c["activa"] = False
                c["revocada"] = time.strftime("%Y-%m-%d %H:%M:%S")
        claves_pro_guardar(lista)
        # Y en la vía en línea, que antes no se tocaba.
        s_list = pro_leer()
        for s in s_list:
            if _registro_clave_coincide(s, clave) or _registro_clave_es_pista(s, clave):
                s["revocada"] = time.strftime("%Y-%m-%d %H:%M:%S")
                s["estado"] = "revocada"
        pro_guardar(s_list)
        self._json({"ok": True})

    def _api_admin_claves_enviar(self):
        """Envía una clave Pro por correo. Para que el administrador no tenga
        que copiar y pegar la clave a mano, que es donde se perdían."""
        if not self._requiere_admin():
            self._json({"ok": False, "error": _msg("solo_admin", self.headers)}, 403)
            return
        p = self._cuerpo()
        clave = str(p.get("clave", "")).strip()
        para = str(p.get("email", "")).strip().lower()
        if not clave or not re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]+$", para):
            self._json(
                {"ok": False, "error": _msg("ad_clave_correo", self.headers)}, 400
            )
            return
        notas = ""
        encontrada = False
        for c in claves_pro_leer():
            if _registro_clave_coincide(c, clave):
                notas = str(c.get("nota") or "")
                encontrada = True
                break
        if not encontrada:
            # Con solo la pista no hay clave que enviar: ya no se guarda.
            self._json(
                {"ok": False, "error": "esa clave ya no se puede reenviar: "
                 "solo se guarda su huella. Revócala y crea otra."},
                400,
            )
            return
        precio = config_leer().get("pro_precio") or ""
        cuerpo = (
            "Hola,\n\nAquí tienes tu clave Pro para SkateDS:\n\n"
            "    %s\n\n"
            "Qué hacer con ella:\n"
            "1. Abre https://skateds.duckdns.org:8642\n"
            "   (o, si la guardaste, https://musicds.duckdns.org:8642)\n"
            "2. Entra con tu usuario y contraseña (o pide la prueba gratuita).\n"
            "3. En la pantalla de entrada, escribe la clave en «¿No tienes "
            "cuenta Pro?».\n\n"
            "La clave es de un solo dispositivo y dura 365 días%s.\n\n"
            "Si tienes cualquier duda, contesta a este correo.\n\n"
            "— SkateDS"
        ) % (clave, (". Lo que has pagado: " + precio) if precio else "")
        ok, det = correo_enviar(
            para,
            "Tu clave Pro de SkateDS",
            cuerpo + ("\n\n[Ref: %s]" % notas if notas else ""),
        )
        self._json({"ok": bool(ok), "error": None if ok else (det or "fallo")})

    def _api_admin_config_ver(self):
        if not self._requiere_admin():
            self._json({"ok": False, "error": _msg("solo_admin", self.headers)}, 403)
            return
        self._json({"ok": True, "config": config_leer()})

    # ---------- Novedades de versión ----------
    # Tres piezas que comparten datos:
    #   · novedades.json       → las novedades (las gestiona el administrador)
    #   · novedades_vistas.json→ contador POR USUARIO y POR NOVEDAD
    # La AUDIENCIA se filtra AQUÍ, en el servidor: un usuario Pro o Free no
    # recibe en la respuesta los mensajes marcados `solo_admin`, aunque
    # manipule la petición o mire la respuesta en crudo.

    ARCHIVO_NOVEDADES = _d("novedades.json")
    ARCHIVO_NOVEDADES_VISTAS = _d("novedades_vistas.json")
    SEMILLA_NOVEDADES = os.path.join(BASE, "novedades.json")
    NOVEDADES_REINTENTO = 5  # segundos de margen: una recarga no cuenta dos veces

    IDIOMAS_APP = ("es", "ca", "eu", "gl")

    def _texto_idioma(self, crudo, idioma):
        """Resuelve el texto de un mensaje al idioma que toca.

        Un mensaje puede venir como cadena (el mismo texto en todos los
        idiomas) o como mapa {"es": …, "ca": …, …}. Si el idioma pedido no
        está, se cae al español y, si tampoco, al primero que haya."""
        if isinstance(crudo, dict):
            for clave in (idioma, "es"):
                if str(crudo.get(clave) or "").strip():
                    return str(crudo.get(clave)).strip()[:400]
            for v in crudo.values():
                if str(v or "").strip():
                    return str(v).strip()[:400]
            return ""
        return str(crudo or "").strip()[:400]

    def _puntos_crudos(self, crudos):
        """Forma cruda de los mensajes: mantiene el mapa de idiomas para que
        el editor pueda trabajarlos uno a uno y el endpoint traducirlos."""
        salida = []
        for x in (crudos or [])[:24]:
            if isinstance(x, dict):
                cuerpo = x.get("texto") if "texto" in x else x
                solo = bool(x.get("solo_admin"))
                if isinstance(cuerpo, dict):
                    textos = {
                        k: str(v)[:400]
                        for k, v in cuerpo.items()
                        if str(v or "").strip()
                    }
                    if textos:
                        salida.append({"texto": textos, "solo_admin": solo})
                else:
                    t = str(cuerpo or "").strip()[:400]
                    if t:
                        salida.append({"texto": t, "solo_admin": solo})
            else:
                t = str(x).strip()[:400]
                if t:
                    salida.append({"texto": t, "solo_admin": False})
        return salida

    def _puntos_normaliza(self, crudos, idioma=None):
        """Mensajes de una novedad. Acepta las tres formas que hay en juego:
        una lista de cadenas (todo público, la semilla original), una lista de
        {texto, solo_admin} y la forma traducida {es/ca/eu/gl, solo_admin}.
        Devuelve siempre {texto, solo_admin} resuelto al idioma pedido."""
        salida = []
        for x in (crudos or [])[:24]:
            if isinstance(x, dict):
                cuerpo = x.get("texto") if "texto" in x else x
                solo = bool(x.get("solo_admin"))
                texto = self._texto_idioma(cuerpo, idioma or "es")
                if texto:
                    salida.append({"texto": texto, "solo_admin": solo})
            else:
                texto = str(x).strip()[:400]
                if texto:
                    salida.append({"texto": texto, "solo_admin": False})
        return salida

    def _novedad_normaliza(self, v, indice):
        """Campos que necesita el sistema, vengan de la semilla (fichero que
        viaja con el código) o del editor del administrador."""
        try:
            maxv = max(1, min(1000000, int(str(v.get("max_vistas") or 1).strip())))
        except (TypeError, ValueError):
            maxv = 1
        return {
            "id": str(v.get("id") or ("nov-%s-%s" % (v.get("version") or "x", indice)))[
                :40
            ],
            "version": str(v.get("version") or "")[:24],
            "fecha": str(v.get("fecha") or "")[:16],
            "titulo": self._texto_idioma(v.get("titulo"), "es")[:140],
            # El título CRUDO (mapa por idioma) se conserva tal cual vino: si
            # ya está guardado se respeta, y solo si no existe se deriva. Si
            # se recalculara siempre desde `titulo`, los idiomas traducidos se
            # perderían en cada lectura.
            "titulo_crudo": (
                v.get("titulo_crudo")
                if isinstance(v.get("titulo_crudo"), dict)
                else (
                    v.get("titulo")
                    if isinstance(v.get("titulo"), dict)
                    else str(v.get("titulo") or "")[:140]
                )
            ),
            # Cada MENSAJE lleva su propia audiencia: un cuadro de novedades
            # puede tener avisos para todos y avisos solo de administración.
            # `puntos` sale resuelto a español (valor de referencia) y
            # `puntos_crudos` conserva los textos por idioma, que es lo que
            # se resuelve en cada petición y lo que edita el administrador.
            # Igual que el título: si ya viene guardado, NO se recalcula.
            "puntos": self._puntos_normaliza(v.get("puntos"), "es"),
            "puntos_crudos": (
                self._puntos_crudos(v.get("puntos_crudos"))
                if v.get("puntos_crudos")
                else self._puntos_crudos(v.get("puntos"))
            ),
            # solo_admin: novedades de Administración, configuración o
            # mantenimiento. Las ve solo el administrador.
            "solo_admin": bool(v.get("solo_admin")),
            "activa": True if v.get("activa") is None else bool(v.get("activa")),
            "max_vistas": maxv,
        }

    def novedades_leer(self):
        """Lista de novedades. La primera vez migra el fichero que viaja con
        el código, conservando el historial ya publicado."""
        if not os.path.isfile(self.ARCHIVO_NOVEDADES):
            try:
                with open(self.SEMILLA_NOVEDADES, encoding="utf-8") as f:
                    datos = json.load(f) or {}
            except Exception:
                datos = {}
            lista = [
                self._novedad_normaliza(v, i)
                for i, v in enumerate(datos.get("versiones") or [])
            ]
            self.novedades_guardar(lista)
            return lista
        try:
            with open(self.ARCHIVO_NOVEDADES, encoding="utf-8") as f:
                datos = json.load(f) or {}
            return [
                self._novedad_normaliza(v, i)
                for i, v in enumerate(datos.get("versiones") or [])
            ]
        except Exception:
            return []

    def novedades_guardar(self, lista):
        try:
            with open(self.ARCHIVO_NOVEDADES, "w", encoding="utf-8") as f:
                json.dump({"versiones": lista}, f, ensure_ascii=False, indent=1)
            return True
        except Exception:
            return False

    def novedades_vistas_leer(self):
        try:
            with open(self.ARCHIVO_NOVEDADES_VISTAS, encoding="utf-8") as f:
                return json.load(f) or {}
        except Exception:
            return {}

    def novedades_vistas_guardar(self, datos):
        try:
            with open(self.ARCHIVO_NOVEDADES_VISTAS, "w", encoding="utf-8") as f:
                json.dump(datos, f)
            return True
        except Exception:
            return False

    def _api_novedades(self):
        """Notas de la versión para el aviso automático y el botón fijo.

        PÚBLICO a propósito (ver do_GET): el aviso tiene que poder salirle a
        cualquiera. Lo que NO es público es la AUDIENCIA: si hay sesión y no
        es de administrador, los mensajes `solo_admin` se quitan aquí, en el
        servidor, antes de construir la respuesta.
        """
        cfg = config_leer()
        try:
            seg = max(3, min(60, int(cfg.get("novedades_segundos", 10) or 10)))
        except (TypeError, ValueError):
            seg = 10
        # El idioma de los textos: por defecto el de la peticion (cookie), pero
        # se puede pedir uno concreto con ?idioma=. Lo usa el cuadro de correo
        # de Administracion, que llena el hueco [Novedades de la version] con
        # las notas EN EL IDIOMA DEL ENVIO: si no, un correo en catalan podia
        # llevar las novedades en castellano.
        try:
            consulta0 = urllib.parse.parse_qs(
                urllib.parse.urlparse(self.path).query or ""
            )
            pedido = (consulta0.get("idioma") or [""])[0].strip().lower()
        except Exception:
            pedido = ""
        idioma = pedido if pedido in IDIOMAS_CORREO else self._idioma_peticion()
        ses = self._sesion_actual()
        uid = (ses or {}).get("id") or (ses or {}).get("usuario") or ""
        es_admin = bool(ses) and ses.get("rol") == "admin"
        lista = self.novedades_leer()
        vistos = (self.novedades_vistas_leer().get(uid) or {}) if uid else {}
        # El botón «Novedades» consulta también el HISTORIAL: pide ?todas=1 y
        # recibe además las novedades ya retiradas. El aviso automático pide
        # siempre sin ese parámetro, así no se le dispara con notas viejas.
        try:
            consulta = urllib.parse.parse_qs(
                urllib.parse.urlparse(self.path).query or ""
            )
            todas = (consulta.get("todas") or [""])[0].lower() in (
                "1",
                "true",
                "si",
                "sí",
                "yes",
            )
        except Exception:
            todas = False
        salida = []
        for n in lista:
            if not n["activa"] and not todas:
                continue
            # AUDIENCIA, en el servidor: sin sesión de administrador, los
            # mensajes marcados solo_admin se quitan antes de responder. Si la
            # novedad se queda sin ningún mensaje visible, no se incluye.
            puntos = self._puntos_normaliza(n.get("puntos_crudos"), idioma)
            if not es_admin:
                puntos = [x for x in puntos if not x["solo_admin"]]
            if not puntos:
                continue
            marca = vistos.get(n["id"]) or {}
            try:
                vistas = max(0, int(marca.get("n") or 0))
            except (TypeError, ValueError):
                vistas = 0
            # Respuesta pública: solo lo que necesita el cliente. Los campos internos
            # (textos crudos por idioma) se quedan fuera: son para el editor.
            copia = {
                "id": n["id"],
                "version": n["version"],
                "fecha": n["fecha"],
                "titulo": self._texto_idioma(
                    n.get("titulo_crudo") or n.get("titulo"), idioma
                )[:140],
                "solo_admin": n["solo_admin"],
                "max_vistas": n["max_vistas"],
                "puntos": puntos,
            }
            copia["vistas"] = vistas
            copia["restantes"] = max(0, n["max_vistas"] - vistas)
            salida.append(copia)
        # La más nueva primero: por versión y, a igualdad, por fecha e id.
        salida.sort(key=lambda n: (n["version"], n["fecha"], n["id"]), reverse=True)
        # Lista de versiones con notas visibles, sin repetir. Le sirve al
        # cliente para saber qué versiones puede consultar sin recorrer la
        # respuesta entera.
        versiones_vistas = []
        for n in salida:
            if n["version"] and n["version"] not in versiones_vistas:
                versiones_vistas.append(n["version"])
        self._json(
            {
                "ok": True,
                "version": _version_actual(),
                "segundos": seg,
                "novedades": salida,
                "versiones": versiones_vistas,
                "admin": es_admin,
            }
        )

    def _api_novedades_vista(self):
        """Registra una visualización de UNA novedad para el usuario de la
        sesión. El contador no lo puede tocar el cliente: solo incrementa.

        Protección contra recargas y peticiones repetidas: si la última marca
        de este usuario y esta novedad es de hace pocos segundos, no se
        cuenta otra vez (pero se devuelve el estado actual)."""
        ses = self._sesion_actual()
        if not ses:
            self._json({"ok": False, "error": _msg("sin_sesion", self.headers)}, 401)
            return
        uid = str(ses.get("id") or ses.get("usuario") or "")
        p = self._cuerpo()
        nid = str(p.get("id") or "")[:40]
        if not nid:
            self._json({"ok": False, "error": _msg("nov_falta", self.headers)}, 400)
            return
        ahora = time.time()
        datos = self.novedades_vistas_leer()
        por_usuario = datos.get(uid) or {}
        marca = por_usuario.get(nid) or {}
        try:
            vistas = max(0, int(marca.get("n") or 0))
        except (TypeError, ValueError):
            vistas = 0
        try:
            ultima = float(marca.get("t") or 0)
        except (TypeError, ValueError):
            ultima = 0.0
        contada = False
        if ahora - ultima >= self.NOVEDADES_REINTENTO:
            vistas += 1
            contada = True
        por_usuario[nid] = {"n": vistas, "t": ahora}
        datos[uid] = por_usuario
        self.novedades_vistas_guardar(datos)
        self._json({"ok": True, "id": nid, "vistas": vistas, "contada": contada})

    def _api_admin_novedades_ver(self):
        if not self._requiere_admin():
            self._json({"ok": False, "error": _msg("solo_admin", self.headers)}, 403)
            return
        lista = self.novedades_leer()
        vistos = self.novedades_vistas_leer()
        totales = {}
        for uid, mapa in (vistos or {}).items():
            for nid, marca in (mapa or {}).items():
                try:
                    totales[nid] = totales.get(nid, 0) + max(
                        0, int(marca.get("n") or 0)
                    )
                except (TypeError, ValueError):
                    pass
        # Orden de trabajo: las activas primero y, dentro, la más nueva.
        lista.sort(
            key=lambda n: (not n["activa"], n["version"], n["fecha"]), reverse=False
        )
        salida = []
        for n in lista:
            # El editor trabaja con los textos CRUDOS (mapa por idioma), para
            # poder traducir sin pisar los demás idiomas.
            crudos = n.get("puntos_crudos") or []
            salida.append(
                {
                    "id": n["id"],
                    "version": n["version"],
                    "fecha": n["fecha"],
                    "titulo": n.get("titulo_crudo")
                    if isinstance(n.get("titulo_crudo"), dict)
                    else {"es": n.get("titulo") or ""},
                    "activa": n["activa"],
                    "max_vistas": n["max_vistas"],
                    "total_vistas": totales.get(n["id"], 0),
                    "puntos": [
                        {
                            "texto": (
                                x["texto"]
                                if isinstance(x.get("texto"), dict)
                                else {"es": x.get("texto") or ""}
                            ),
                            "solo_admin": x.get("solo_admin"),
                        }
                        for x in crudos
                    ],
                }
            )
        self._json(
            {
                "ok": True,
                "novedades": salida,
                "idiomas": list(self.IDIOMAS_APP),
                "segundos": int(config_leer().get("novedades_segundos", 10) or 10),
            }
        )

    def _api_admin_novedades_guardar(self):
        """Crea o modifica una novedad. Modificar NO borra el contador: se
        guarda por id, así las visualizaciones ya registradas siguen en su
        sitio y la novedad no "desaparece" para los demás usuarios."""
        if not self._requiere_admin():
            self._json({"ok": False, "error": _msg("solo_admin", self.headers)}, 403)
            return
        p = self._cuerpo()
        idioma_titulo = str(p.get("idioma") or "es")[:2]
        if idioma_titulo not in self.IDIOMAS_APP:
            idioma_titulo = "es"
        titulo_entra = p.get("titulo")
        if isinstance(titulo_entra, dict):
            titulo = str(
                titulo_entra.get(idioma_titulo) or titulo_entra.get("es") or ""
            ).strip()
        else:
            titulo = str(titulo_entra or "").strip()
        if not titulo:
            self._json(
                {"ok": False, "error": _msg("ad_titulo_vacio", self.headers)}, 400
            )
            return
        crudo_max = p.get("max_vistas")
        maxv = None
        if not (crudo_max is None or str(crudo_max).strip() == ""):
            # Si el administrador pone un número, se valida. Si deja el campo
            # como estaba, no se toca: más abajo se respeta el valor previo.
            try:
                maxv = int(str(crudo_max).strip())
            except (TypeError, ValueError):
                self._json({"ok": False, "error": _msg("ad_vistas", self.headers)}, 400)
                return
            if maxv < 1 or maxv > 1000000:
                self._json({"ok": False, "error": _msg("ad_vistas", self.headers)}, 400)
                return
        fecha = str(p.get("fecha") or "").strip()[:16]
        if fecha and not re.fullmatch(r"\d{4}-\d{2}-\d{2}", fecha):
            self._json({"ok": False, "error": _msg("ad_fecha", self.headers)}, 400)
            return

        # Dos bloques de mensajes: «para todos» y «solo administración». No
        # es un selector complejo: es la regla fija de audiencia (1.2).
        # Lo que llega es UN idioma: se fusiona con los demás, no se pisan.
        def _lineas(valor):
            if isinstance(valor, list):
                return [str(x).strip() for x in valor if str(x).strip()]
            if isinstance(valor, str):
                return [x.strip() for x in valor.split("\n") if x.strip()]
            return []

        def _fusionar(crudos_viejos, lineas_nuevas, solo):
            """Mantiene los idiomas que no se están editando: cada posición se
            casa por orden, y si el administrador añade o quita líneas, la
            lista crece o se acorta sin perder la traducción de las demás."""
            salida = []
            for i, linea in enumerate(lineas_nuevas):
                viejo = crudos_viejos[i] if i < len(crudos_viejos) else {}
                if isinstance(viejo, dict) and isinstance(viejo.get("texto"), dict):
                    textos = dict(viejo["texto"])
                else:
                    textos = {"es": str((viejo or {}).get("texto") or "")[:400]}
                textos[idioma_titulo] = linea[:400]
                if not textos.get("es"):
                    textos["es"] = linea[:400]
                salida.append({"texto": textos, "solo_admin": solo})
            return salida

        lista = self.novedades_leer()
        nid = str(p.get("id") or "").strip()[:40]
        existente = None
        for n in lista:
            if n["id"] == nid:
                existente = n
                break
        # Si es una novedad existente (con id), cargamos sus puntos_crudos
        if existente:
            previos = list(existente.get("puntos_crudos") or [])
        else:
            previos = []
        solo_previos = [x for x in previos if x.get("solo_admin")]
        todos_previos = [x for x in previos if not x.get("solo_admin")]
        puntos = _fusionar(
            todos_previos, _lineas(p.get("puntos") or []), False
        ) + _fusionar(solo_previos, _lineas(p.get("puntos_admin") or []), True)
        if existente is None:
            # Novedad nueva: id estable y único.
            nid = "nov-%s" % secrets.token_hex(6)
            existente = {
                "id": nid,
                "version": "",
                "fecha": "",
                "titulo": "",
                "puntos": [],
                "solo_admin": False,
                "activa": True,
                "max_vistas": 1,
            }
            lista.append(existente)
        titulo_guardar = existente.get("titulo_crudo")
        if not isinstance(titulo_guardar, dict):
            titulo_guardar = {"es": str(titulo_guardar or "")[:140]}
        titulo_guardar[idioma_titulo] = titulo[:140]
        if not titulo_guardar.get("es"):
            titulo_guardar["es"] = titulo[:140]
        existente["titulo"] = self._texto_idioma(titulo_guardar, "es")[:140]
        existente["titulo_crudo"] = titulo_guardar
        existente["version"] = str(p.get("version") or _version_actual())[:24]
        existente["fecha"] = fecha or time.strftime("%Y-%m-%d")
        existente["puntos"] = [
            {
                "texto": self._texto_idioma(x.get("texto"), "es")[:400],
                "solo_admin": bool(x.get("solo_admin", False)),
            }
            for x in puntos
        ][:24]
        # Guardar también la forma CRUDA (mapa por idioma): es lo que lee el
        # editor para traducir y lo que resuelve el endpoint público. Sin
        # esto, una segunda edición perdería los idiomas ya traducidos.
        existente["puntos_crudos"] = [
            {
                "texto": (
                    {k: str(v)[:400] for k, v in x["texto"].items()}
                    if isinstance(x.get("texto"), dict)
                    else {"es": self._texto_idioma(x.get("texto"), "es")[:400]}
                ),
                "solo_admin": bool(x.get("solo_admin", False)),
            }
            for x in puntos
        ][:24]
        existente["solo_admin"] = bool(p.get("solo_admin"))
        existente["activa"] = True if p.get("activa") is None else bool(p.get("activa"))
        existente["max_vistas"] = (
            maxv
            if maxv is not None
            else max(1, min(1000000, int(existente.get("max_vistas") or 1)))
        )
        self.novedades_guardar(lista)
        self._json({"ok": True, "id": nid})

    def _api_admin_novedades_borrar(self):
        if not self._requiere_admin():
            self._json({"ok": False, "error": _msg("solo_admin", self.headers)}, 403)
            return
        p = self._cuerpo()
        nid = str(p.get("id") or "").strip()[:40]
        if not nid:
            self._json({"ok": False, "error": _msg("nov_falta", self.headers)}, 400)
            return
        lista = self.novedades_leer()
        quedan = [n for n in lista if n["id"] != nid]
        if len(quedan) == len(lista):
            self._json({"ok": False, "error": _msg("ad_novedad_no", self.headers)}, 404)
            return
        self.novedades_guardar(quedan)
        # Los contadores de esa novedad se van con ella: si se vuelve a crear
        # con el mismo texto, es una novedad NUEVA (id nuevo).
        vistos = self.novedades_vistas_leer()
        for uid, mapa in list((vistos or {}).items()):
            if nid in (mapa or {}):
                del mapa[nid]
        self.novedades_vistas_guardar(vistos)
        self._json({"ok": True})

    def _api_admin_certificado(self):
        if not self._requiere_admin():
            self._json({"ok": False, "error": _msg("solo_admin", self.headers)}, 403)
            return
        cert = estado_certificado(self.headers)
        cert["ok"] = True
        cert["url"] = config_leer().get("url_publica") or ""
        cert["renovacion"] = _ESTADO_CERT["resultado"]
        cert["renovaciones"] = _ESTADO_CERT["renovaciones"]
        cert["script_presente"] = os.path.isfile(RUTA_RENOVAR)
        self._json(cert)

    def _api_admin_config_guardar(self):
        if not self._requiere_admin():
            self._json({"ok": False, "error": _msg("solo_admin", self.headers)}, 403)
            return
        # URL pública: si sigue siendo la de desarrollo y esta petición entra
        # por un dominio público, se guarda la real. Así Configuración deja de
        # enseñar `http://localhost:8642/` y cualquier camino que use `url_base`
        # acierta. Solo se hace al GUARDAR (nunca en una lectura) y solo si el
        # valor guardado sigue siendo el de desarrollo: uno puesto a mano se
        # respeta.
        try:
            proto, host = _reenviado_proxy(self.headers)
        except Exception:
            proto, host = "", ""
        if proto == "https" and host:
            base = config_leer().get("url_base") or ""
            if not str(base).startswith("https://"):
                parcial_url = (
                    str(base)
                    if str(base).startswith("http://localhost")
                    else CONFIG_POR_DEFECTO.get("url_base", "")
                )
                if "localhost" in parcial_url:
                    self._PARCIAL_URL = "https://%s" % host
        p = self._cuerpo()
        permitido = {
            "ia_proveedor_defecto",
            "dias_prueba",
            "texto_prueba_caducada",
            "texto_ia_fallo",
            "pro_precio",
            "bizum_telefono",
            "payment_link_pro",
            "politica_privacidad",
            # Ajustes del código de acceso Free y de la URL pública.
            # Sin ellos aquí no hay forma de cambiarlos desde la app:
            # `config_guardar()` ignora en silencio lo que no está en
            # `CONFIG_POR_DEFECTO`.
            "url_base",
            "free_codigo_largo",
            "free_codigo_minutos",
            "free_codigo_intentos",
            "free_reenvio_seg",
            "free_envios_hora",
            "novedades_segundos",
        }
        parcial = {k: v for k, v in p.items() if k in permitido}
        if "novedades_segundos" in parcial:
            # Duración del aviso de novedades: número entero y razonable. Si
            # llega vacío o absurdo se rechaza con el motivo, para que el
            # administrador no se quede con un aviso invisible o eterno.
            try:
                seg = int(str(parcial["novedades_segundos"]).strip())
            except (TypeError, ValueError):
                self._json(
                    {"ok": False, "error": _msg("ad_seg_num", self.headers)}, 400
                )
                return
            if seg < 3 or seg > 60:
                self._json(
                    {"ok": False, "error": _msg("ad_seg_rango", self.headers)}, 400
                )
                return
            parcial["novedades_segundos"] = seg
        if "dias_prueba" in parcial:
            try:
                parcial["dias_prueba"] = max(1, min(365, int(parcial["dias_prueba"])))
            except (TypeError, ValueError):
                parcial["dias_prueba"] = 7
        if "url_base" in parcial:
            base = str(parcial.get("url_base") or "").strip()
            if not base.startswith(("http://", "https://")):
                self._json(
                    {"ok": False, "error": _msg("ad_url_base", self.headers)}, 400
                )
                return
            # Siempre con barra final: de ahí sale el redirect_uri.
            parcial["url_base"] = base if base.endswith("/") else base + "/"
        for clave in (
            "free_codigo_largo",
            "free_codigo_minutos",
            "free_codigo_intentos",
            "free_reenvio_seg",
            "free_envios_hora",
        ):
            if clave in parcial:
                try:
                    parcial[clave] = int(parcial[clave])
                except (TypeError, ValueError):
                    self._json(
                        {"ok": False, "error": _msg("ad_num", self.headers) % clave},
                        400,
                    )
                    return
        if getattr(self, "_PARCIAL_URL", ""):
            parcial["url_base"] = self._PARCIAL_URL
            self._PARCIAL_URL = ""
        cfg = config_guardar(parcial)
        self._json({"ok": True, "config": cfg})

    # ---------- Usuarios (solo admin) ----------
    def _api_admin_usuarios_listar(self):
        if not self._requiere_admin():
            self._json({"ok": False, "error": _msg("solo_admin", self.headers)}, 403)
            return
        dias = int(config_leer().get("dias_prueba", 7) or 7)
        lista = []
        for u in usuarios_leer():
            lista.append(
                {
                    "id": u.get("id"),
                    "usuario": u.get("usuario"),
                    "email": u.get("email", ""),
                    "rol": u.get("rol"),
                    "estado": u.get("estado", "activo"),
                    # ¿Recibe avisos por correo? El administrador lo ve, con la
                    # fecha desde la que está fuera, y lo puede cambiar (por si
                    # alguien se arrepiente o lo pide por otra vía).
                    "baja_correo": bool(u.get("baja_correo")),
                    "baja_desde": _baja_correo_texto(u),
                    "historial_avisos": _historial_avisos_lineas(u),
                    "creado": u.get("creado", ""),
                    "nota": u.get("nota", ""),
                    "pro_hasta": u.get("pro_hasta"),
                    "origen": "usuarios",
                    "metodos": ["usuario_clave"],
                    # Días de prueba restantes, como número entero redondeando hacia arriba:
                    # el primer día tiene que decir 7, no 6,99. Un decimal no le
                    # sirve de nada al administrador y parece un error.
                    "dias_restantes": (
                        None
                        if u.get("rol") != "free"
                        else int(-(-trial_restante(u, dias) // 86400 // 1))
                    ),
                }
            )
        # Cuentas creadas por correo (prueba gratuita identificada). Viven en
        # su propio registro, pero son cuentas internas de verdad y tienen que
        # aparecer y poder gestionarse aquí: si no, el administrador no ve a
        # nadie de los que entran por correo.
        ahora = time.time()
        for uid, fu in (_free_leer().get("usuarios") or {}).items():
            inicio = float(fu.get("inicio_ts") or 0) or None
            caduca = float(fu.get("caduca_ts") or 0) or None
            if inicio and caduca:
                dias_rest = int(-(-max(0.0, caduca - ahora) // 86400 // 1))
            else:
                dias_rest = None
            lista.append(
                {
                    "id": uid,
                    "usuario": _free_email_normal(fu.get("email")),
                    "email": _free_email_normal(fu.get("email")),
                    "rol": fu.get("rol", "free") or "free",
                    "estado": fu.get("estado", "activo") or "activo",
                    # Los avisos por correo también se ven aquí: estas cuentas
                    # reciben los envíos igual que las demás.
                    "baja_correo": bool(fu.get("baja_correo")),
                    "baja_desde": _baja_correo_texto(fu),
                    "historial_avisos": _historial_avisos_lineas(fu),
                    "creado": (
                        time.strftime(
                            "%Y-%m-%d %H:%M:%S",
                            time.localtime(fu.get("creado_ts") or 0),
                        )
                        if fu.get("creado_ts")
                        else ""
                    ),
                    "nota": fu.get("nota", ""),
                    "pro_hasta": fu.get("pro_hasta_ts"),
                    "origen": "prueba_correo",
                    "metodos": _free_metodos(fu),
                    "email_verificado": bool(fu.get("email_verificado")),
                    "prueba_inicio": inicio,
                    "prueba_caduca": caduca,
                    "dias_restantes": dias_rest,
                    "ultimo_acceso": _free_ultimo_acceso(fu),
                }
            )
        self._json({"ok": True, "usuarios": lista})

    def _free_codigo_admin(self, d, uid):
        """El administrador inicia el acceso de una cuenta creada por correo.

        Procedimiento compatible con cómo entran estas cuentas (código de un
        solo uso por correo, no contraseña local):

          1. el administrador pulsa «Enviar código de acceso» en el panel;
          2. el servidor genera un código de un solo uso y lo manda al correo
             de la cuenta (con los mismos límites de envío que el acceso
             normal, para no poder fabricar correos infinitos);
          3. quien posea el correo escribe el código en la pantalla de entrada
             y entra.

        El código NUNCA vuelve al panel ni queda en el registro: solo se dice
        a qué dirección se envió. Así el administrador resuelve una cuenta
        creada por correo que todavía no tiene contraseña sin poder entrar él
        en ella.
        """
        u = (d.get("usuarios") or {}).get(uid)
        if not u:
            self._json(
                {"ok": False, "error": _msg("cuenta_no_encontrada", self.headers)}, 404
            )
            return
        email = _free_email_normal(u.get("email"))
        if not email:
            self._json(
                {"ok": False, "error": _msg("adm_sin_correo", self.headers)}, 400
            )
            return
        cfg = _free_cfg_codigo()
        # Los mismos límites que el acceso normal. Sin esto, el administrador
        # (o una petición repetida) podía fabricar correos infinitos a una
        # cuenta ajena. Se miran ANTES de emitir nada.
        reg = (d.get("codigos") or {}).get(u.get("id")) or {}
        envios = [t for t in (reg.get("envios") or []) if time.time() - t < 3600]
        if (
            envios
            and cfg["reenvio_seg"]
            and time.time() - max(envios) < cfg["reenvio_seg"]
        ):
            _free_guardar(d)
            self._json(
                {
                    "ok": False,
                    "error": _msg("free_codigo_pronto", self.headers),
                    "estado": "espera",
                },
                429,
            )
            return
        if len(envios) >= cfg["envios_hora"]:
            _free_guardar(d)
            self._json(
                {
                    "ok": False,
                    "error": _msg("adm_codigos_pronto", self.headers),
                    "estado": "limite",
                },
                429,
            )
            return
        codigo = _free_codigo_emitir(d, u, cfg)
        _free_guardar(d)
        ok_mail, detalle = correo_enviar(
            email,
            "Código de acceso para tu cuenta de SkateDS",
            "El administrador ha iniciado un acceso a tu cuenta de SkateDS.\n\n"
            "Tu código de verificación es:\n\n    " + codigo + "\n\n"
            "Escríbelo en la pantalla de entrada de SkateDS.\n"
            "Caduca en %d minutos y sólo se puede usar una vez.\n\n"
            "Si no lo esperabas, ignora este mensaje: nadie ha entrado en tu "
            "cuenta.\n" % cfg["minutos"],
        )
        _free_evento(u, "admin_codigo", "código de acceso enviado por el administrador")
        if not ok_mail:
            self._json(
                {
                    "ok": False,
                    "error": _msg("adm_correo_no", self.headers) % detalle[:80],
                },
                400,
            )
            return
        self._json(
            {
                "ok": True,
                "enviado_a": email,
                "caduca_min": cfg["minutos"],
                "detalle": _msg("adm_codigo_enviado", self.headers) % cfg["minutos"],
            }
        )

    def _free_cuenta_borrar(self, d, uid):
        """Borra una cuenta creada por correo y solo lo que es suyo.

        Dependencias, una a una y ninguna más:

          · el registro de la cuenta (`free_prueba.json`);
          · sus sesiones vivas (revocadas);
          · sus proyectos guardados en el servidor (`mis_proyectos.json`,
            que filtra por `usuario`) y la copia que ve el administrador
            (`proyectos_usuarios.json`);
          · los códigos de un solo uso que quedaran pendientes.

        NO se tocan: otros usuarios, datos compartidos, ni la cuenta del
        administrador principal. El borrado es destructivo y la interfaz lo
        confirma antes de llamar.
        """
        u = (d.get("usuarios") or {}).get(uid)
        if not u:
            self._json(
                {"ok": False, "error": _msg("cuenta_no_encontrada", self.headers)}, 404
            )
            return
        if u.get("rol") == "admin" and admins_activos(excluir=uid) <= 0:
            self._json(
                {"ok": False, "error": _msg("cta_borrar_admin", self.headers)}, 403
            )
            return
        # 1. proyectos propios (servidor) y copia del administrador
        try:
            lista = mis_proyectos_leer()
            quedan = [x for x in lista if str(x.get("usuario") or "") != str(uid)]
            if len(quedan) != len(lista):
                mis_proyectos_guardar(quedan)
        except Exception:
            pass
        try:
            ruta_p = ARCHIVO_PROYECTOS
            con_p = {}
            if os.path.isfile(ruta_p):
                with open(ruta_p, "r", encoding="utf-8") as f:
                    con_p = json.load(f)
            if isinstance(con_p, dict) and uid in con_p:
                con_p.pop(uid, None)
                tmp = ruta_p + ".tmp"
                with open(tmp, "w", encoding="utf-8") as f:
                    json.dump(con_p, f, ensure_ascii=False, indent=1)
                try:
                    os.chmod(tmp, 0o600)
                except OSError:
                    pass
                os.replace(tmp, ruta_p)
        except Exception:
            pass
        # 2. códigos de un solo uso pendientes de esa cuenta
        codigos = d.get("codigos") or {}
        if isinstance(codigos, dict) and uid in codigos:
            codigos.pop(uid, None)
        # 3. la cuenta
        email = _free_email_normal(u.get("email"))
        (d.get("usuarios") or {}).pop(uid, None)
        _free_guardar(d)
        # 4. sesiones vivas
        revocadas = _revocar_sesiones_de(uid)
        _free_evento(u, "admin_borrado", "cuenta eliminada por el administrador")
        self._json(
            {
                "ok": True,
                "borrado": uid,
                "revocadas": revocadas,
                "detalle": (
                    "cuenta eliminada con sus proyectos y sesiones"
                    if revocadas
                    else "cuenta eliminada"
                ),
            }
        )

    def _free_cuenta_actualizar(self, d, uid, p):
        """Cambia el rol o el estado de una cuenta creada por correo.

        El cambio se aplica en el registro (fuente de verdad) y se revocan las
        sesiones vivas de esa cuenta: si no, una sesión abierta seguiría
        teniendo el rol antiguo y el «cambio de rol» sería solo de adorno.
        Los datos de la cuenta (proyectos, audios) no se tocan.
        """
        u = d["usuarios"][uid]
        rol = p.get("rol")
        if rol is not None and rol not in ("free", "pro", "admin"):
            self._json({"ok": False, "error": _msg("cta_rol_mal", self.headers)}, 400)
            return
        if p.get("estado") is not None and p.get("estado") not in (
            "activo",
            "bloqueado",
        ):
            self._json(
                {"ok": False, "error": _msg("cta_estado_mal", self.headers)}, 400
            )
            return
        # No dejar el sistema sin ningún administrador: bloquear al último
        # también lo deja fuera.
        if (
            u.get("rol") == "admin"
            and (rol in (None, "free", "pro") or p.get("estado") == "bloqueado")
            and admins_activos(excluir=u["id"]) <= 0
        ):
            self._json(
                {"ok": False, "error": _msg("cta_ultimo_admin", self.headers)}, 403
            )
            return
        antes_rol = u.get("rol", "free") or "free"
        if rol is not None:
            u["rol"] = rol
            if rol == "pro":
                u["pro_hasta_ts"] = time.time() + 365 * 86400
            elif rol != "pro":
                u["pro_hasta_ts"] = None
        if p.get("estado") is not None:
            u["estado"] = p["estado"]
        if p.get("nota") is not None:
            u["nota"] = str(p.get("nota"))[:120]
        # Avisos por correo: mismas dos vías que las cuentas de siempre (el
        # enlace del pie y el botón de Admin), sobre el mismo campo. La fecha
        # se guarda también aquí, para que el administrador sepa desde cuándo
        # alguien está fuera.
        if p.get("baja_correo") is not None:
            ses = self._sesion_actual() or {}
            quien = str(ses.get("usuario") or "admin")
            if p.get("baja_correo"):
                _baja_correo_ahora(u)
                _historial_avisos_anotar(u, "baja", "admin", quien)
            else:
                _baja_correo_quitar(u)
                _historial_avisos_anotar(u, "alta", "admin", quien)
        _free_evento(
            u,
            "admin_cambio",
            "rol %s -> %s, estado %s"
            % (antes_rol, u.get("rol", "free"), u.get("estado", "activo")),
        )
        _free_guardar(d)
        revocadas = _revocar_sesiones_de(u["id"])
        salida = {
            "id": uid,
            "usuario": _free_email_normal(u.get("email")),
            "email": _free_email_normal(u.get("email")),
            "rol": u.get("rol", "free"),
            "estado": u.get("estado", "activo"),
            "nota": u.get("nota", ""),
            "origen": "prueba_correo",
            "metodos": _free_metodos(u),
            "email_verificado": bool(u.get("email_verificado")),
            "prueba_inicio": float(u.get("inicio_ts") or 0) or None,
            "prueba_caduca": float(u.get("caduca_ts") or 0) or None,
            "pro_hasta": u.get("pro_hasta_ts"),
            "sesiones_revocadas": revocadas,
        }
        self._json({"ok": True, "usuario": salida})

    def _api_admin_oidc_ver(self):
        """Estado de los proveedores para el administrador.

        Igual que el público, pero añade si hay secreto guardado (sin
        mostrarlo) para que se vea de un vistazo qué falta.
        """
        if not self._requiere_admin():
            self._json({"ok": False, "error": _msg("solo_admin", self.headers)}, 403)
            return
        d = oidc_leer()
        salida = {}
        for prov, meta in OIDC_PROVEEDORES.items():
            cfg = d.get(prov) or {}
            salida[prov] = {
                "nombre": meta["nombre"],
                "activo": bool(cfg.get("activo")),
                "client_id": str(cfg.get("client_id") or ""),
                "tiene_secreto": bool(str(cfg.get("client_secret") or "").strip()),
                # La MISMA uri que se manda de verdad al proveedor, para que
                # Administración no enseñe una dirección que no se usa.
                "redirect": oidc_redirect_uri(prov, self.headers),
                "origen_url": (
                    "proxy" if self.headers.get("X-Forwarded-Host") else "config"
                ),
                "falta": (oidc_estado_publico()[prov]["falta"]),
            }
        self._json({"ok": True, "proveedores": salida})

    def _api_admin_oidc_guardar(self):
        """Activa o desactiva un proveedor y guarda su configuración.

        El secreto se acepta vacío para no tener que volver a escribirlo, y
        nunca se devuelve en ninguna respuesta.
        """
        if not self._requiere_admin():
            self._json({"ok": False, "error": _msg("solo_admin", self.headers)}, 403)
            return
        p = self._cuerpo()
        prov = str(p.get("proveedor") or "")
        if prov not in OIDC_PROVEEDORES:
            self._json({"ok": False, "error": _msg("ad_proveedor", self.headers)}, 400)
            return
        d = oidc_leer()
        cfg = d.get(prov) or {}
        if "activo" in p:
            cfg["activo"] = bool(p["activo"])
        if str(p.get("client_id") or "").strip():
            cfg["client_id"] = str(p["client_id"]).strip()
        elif "client_id" in p:
            cfg["client_id"] = str(p.get("client_id") or "").strip()
        secreto = str(p.get("client_secret") or "")
        if secreto and secreto != "········":
            cfg["client_secret"] = secreto
        d[prov] = cfg
        oidc_guardar(d)
        # El aviso de Microsoft admite sólo los tipos de cuenta definidos.
        self._json(
            {
                "ok": True,
                "proveedor": oidc_estado_publico()[prov],
                "ms_tipos": list(OIDC_MS_TIPOS),
            }
        )

    def _api_admin_usuarios_crear(self):
        if not self._requiere_admin():
            self._json({"ok": False, "error": _msg("solo_admin", self.headers)}, 403)
            return
        p = self._cuerpo()
        nombre = str(p.get("usuario", "")).strip()[:40]
        email = str(p.get("email", "")).strip().lower()[:80]
        clave = str(p.get("clave", ""))
        rol = str(p.get("rol", "free")).strip().lower()
        nota = str(p.get("nota", "")).strip()[:120]
        if rol not in ("admin", "pro", "free"):
            self._json({"ok": False, "error": _msg("ad_rol", self.headers)}, 400)
            return
        if not nombre or len(clave) < 8:
            self._json(
                {"ok": False, "error": _msg("ad_usuario_clave", self.headers)}, 400
            )
            return
        if not re.match(r"^[^@\s]*$", nombre):
            self._json(
                {
                    "ok": False,
                    "error": _msg("ad_sin_arroba", self.headers) + " (es el email)",
                },
                400,
            )
            return
        if usuario_por_nombre(nombre):
            self._json({"ok": False, "error": _msg("ad_usuario_ya", self.headers)}, 409)
            return
        if email and not email_libre(email):
            self._json({"ok": False, "error": _msg("ad_email_ya", self.headers)}, 409)
            return
        sal = secrets.token_hex(16)
        u = {
            "id": "u_" + secrets.token_hex(4),
            "usuario": nombre,
            "email": email,
            "sal": sal,
            "hash": hash_clave(clave, sal),
            "rol": rol,
            "estado": "activo",
            "creado": time.strftime("%Y-%m-%d %H:%M:%S"),
            "creado_ts": time.time(),
            "nota": nota,
            "pro_hasta": (time.time() + 365 * 86400) if rol == "pro" else None,
        }
        lista = usuarios_leer()
        lista.append(u)
        usuarios_guardar(lista)
        self._json({"ok": True, "id": u["id"], "usuario": nombre, "rol": rol})

    def _api_admin_usuarios_actualizar(self):
        if not self._requiere_admin():
            self._json({"ok": False, "error": _msg("solo_admin", self.headers)}, 403)
            return
        p = self._cuerpo()
        uid = str(p.get("id", ""))
        # Cuenta creada por correo: se gestiona en su propio registro, pero
        # el cambio es de verdad (rol y estado mandan en la sesión siguiente).
        d = _free_leer()
        if uid in (d.get("usuarios") or {}):
            # Enviar un código de acceso: el administrador no puede entrar en
            # la cuenta de otro, pero SÍ puede iniciar el restablecimiento.
            # El código se genera aquí y se manda al correo de la cuenta; el
            # que lo recibe es quien demuestra posing el correo.
            if str(p.get("accion") or "") == "enviar_codigo":
                return self._free_codigo_admin(d, uid)
            return self._free_cuenta_actualizar(d, uid, p)
        lista = usuarios_leer()
        u = next((x for x in lista if x.get("id") == uid), None)
        if not u:
            self._json({"ok": False, "error": _msg("ad_usuario_no", self.headers)}, 404)
            return
        # evitar quedarse sin ningún admin (los dos registros)
        if (
            u.get("rol") == "admin"
            and (p.get("rol") not in (None, "admin") or p.get("estado") == "bloqueado")
            and admins_activos(excluir=uid) <= 0
        ):
            self._json(
                {"ok": False, "error": _msg("cta_ultimo_admin", self.headers)}, 403
            )
            return
        if p.get("rol") in ("admin", "pro", "free"):
            u["rol"] = p["rol"]
            if p["rol"] == "pro":
                u["pro_hasta"] = time.time() + 365 * 86400
            elif p["rol"] != "pro":
                u["pro_hasta"] = None
        if p.get("estado") in ("activo", "bloqueado"):
            u["estado"] = p["estado"]
        if p.get("email") is not None:
            email = str(p.get("email", "")).strip().lower()
            if email and not email_libre(email):
                self._json(
                    {"ok": False, "error": _msg("ad_email_ya", self.headers)}, 409
                )
                return
            u["email"] = email
        if p.get("nota") is not None:
            u["nota"] = str(p.get("nota"))[:120]
        # Avisos por correo: el administrador puede dar de baja —o volver a
        # dar de alta— a quien se lo pide por otra vía (teléfono, otro correo,
        # en persona). Es el MISMO campo que cambia el enlace del pie de los
        # avisos, así que las dos vías acaban en el mismo sitio y no se pisan.
        if p.get("baja_correo") is not None:
            ses = self._sesion_actual() or {}
            quien = str(ses.get("usuario") or "admin")
            if p.get("baja_correo"):
                _baja_correo_ahora(u)
                _historial_avisos_anotar(u, "baja", "admin", quien)
            else:
                _baja_correo_quitar(u)
                _historial_avisos_anotar(u, "alta", "admin", quien)
        clave = str(p.get("clave", ""))
        if clave:
            if len(clave) < 8:
                self._json(
                    {"ok": False, "error": _msg("ad_clave_8", self.headers)}, 400
                )
                return
            sal = secrets.token_hex(16)
            u["sal"], u["hash"] = sal, hash_clave(clave, sal)
        usuarios_guardar(lista)
        # Cambiar el rol, el estado o la contraseña cierra las sesiones
        # vivas de esa cuenta. Sin eso, quien estuviera dentro seguía
        # trabajando con el rol anterior —o bloqueado y trabajando— hasta
        # que caducara la sesión. Las cuentas por correo ya lo hacían;
        # estas no.
        if p.get("rol") is not None or p.get("estado") is not None or clave:
            revocadas = _revocar_sesiones_de(u.get("id"))
        else:
            revocadas = 0

        # Se devuelve siempre el mismo resumen para las cuentas de ambos
        # orígenes: la pantalla lo usa para confirmar el cambio y antes se
        # quedaba sin datos («Rol de undefined: undefined»).
        self._json(
            {
                "ok": True,
                "usuario": {
                    "id": u.get("id"),
                    "usuario": u.get("usuario"),
                    "email": u.get("email", ""),
                    "rol": u.get("rol"),
                    "estado": u.get("estado", "activo"),
                    "origen": "usuarios",
                    "metodos": ["usuario_clave"],
                },
                "sesiones_cerradas": revocadas,
                "detalle": _msg("ad_usuario_ok", self.headers),
            }
        )

    def _api_admin_usuarios_borrar(self):
        if not self._requiere_admin():
            self._json({"ok": False, "error": _msg("solo_admin", self.headers)}, 403)
            return
        p = self._cuerpo()
        uid = str(p.get("id", ""))
        # Cuentas creadas por correo: se pueden borrar, pero borrando de verdad
        # todo lo que es de esa cuenta y nada más. Antes se rechazaba siempre
        # («se bloquean, no se borran»), así que el administrador no podía
        # cumplir una petición de eliminación de datos. Se hace aquí, en el
        # servidor, y con las dependencias una a una.
        d = _free_leer()
        if uid in (d.get("usuarios") or {}):
            return self._free_cuenta_borrar(d, uid)
        lista = usuarios_leer()
        u = next((x for x in lista if x.get("id") == uid), None)
        if not u:
            self._json({"ok": False, "error": _msg("ad_usuario_no", self.headers)}, 404)
            return
        if u.get("rol") == "admin" and admins_activos(excluir=uid) <= 0:
            self._json(
                {"ok": False, "error": _msg("cta_borrar_admin", self.headers)}, 403
            )
            return
        usuarios_guardar([x for x in lista if x.get("id") != uid])
        self._json({"ok": True})

    # ---------- Capas editables por tipo (nomenclatura, reglas, indice) ----------
    def _ruta_capa(self, tipo, temporada=None):
        tipos = {
            "nomenclatura": "nomenclatura_admin.json",
            "reglas": "reglas_admin.json",
        }
        if tipo in tipos:
            if not re.match(r"^[0-9]{4}$", str(temporada or "")):
                return None
            return os.path.join(BASE, "reglamentos", str(temporada), tipos[tipo])
        if tipo == "indice":
            return os.path.join(BASE, "reglamentos", "indice_admin.json")
        return None

    def _api_admin_capa_ver(self):
        if not self._requiere_admin():
            self._json({"ok": False, "error": _msg("solo_admin", self.headers)}, 403)
            return
        p = self._cuerpo()
        ruta = self._ruta_capa(str(p.get("tipo", "")), p.get("temporada"))
        if not ruta:
            self._json({"ok": False, "error": _msg("ad_tipo_temp", self.headers)}, 400)
            return
        datos = None
        if os.path.isfile(ruta):
            try:
                with open(ruta, "r", encoding="utf-8") as f:
                    datos = json.load(f)
            except Exception:
                datos = None
        self._json(
            {
                "ok": True,
                "tipo": p.get("tipo"),
                "capa": datos,
                "existe": datos is not None,
            }
        )

    def _api_admin_capa_guardar(self):
        if not self._requiere_admin():
            self._json({"ok": False, "error": _msg("solo_admin", self.headers)}, 403)
            return
        p = self._cuerpo()
        tipo = str(p.get("tipo", ""))
        ruta = self._ruta_capa(tipo, p.get("temporada"))
        if not ruta:
            self._json({"ok": False, "error": _msg("ad_tipo_temp", self.headers)}, 400)
            return
        if p.get("borrar"):
            if os.path.isfile(ruta):
                os.remove(ruta)
            self._json({"ok": True, "borrada": True})
            return
        capa = p.get("capa")
        if capa is None:
            self._json({"ok": False, "error": _msg("ad_falta_capa", self.headers)}, 400)
            return
        os.makedirs(os.path.dirname(ruta), exist_ok=True)
        tmp = ruta + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(capa, f, ensure_ascii=False, indent=1)
        os.replace(tmp, ruta)
        self._json({"ok": True})

    # ---------- Crear / borrar temporadas ----------
    def _api_admin_temporadas(self):
        if not self._requiere_admin():
            self._json({"ok": False, "error": _msg("solo_admin", self.headers)}, 403)
            return
        p = self._cuerpo()
        accion = str(p.get("accion", "listar"))
        ruta_indice = self._ruta_capa("indice")
        indice = {"temporadas": []}
        if os.path.isfile(ruta_indice):
            try:
                with open(ruta_indice, "r", encoding="utf-8") as f:
                    indice = json.load(f)
            except Exception:
                indice = {"temporadas": []}
        indice.setdefault("temporadas", [])

        if accion == "crear":
            tid = str(p.get("id", "")).strip()
            nombre = str(p.get("nombre", "")).strip() or ("Temporada " + tid)
            if not re.match(r"^[0-9]{4}$", tid):
                self._json(
                    {"ok": False, "error": _msg("temp_id_anio", self.headers)}, 400
                )
                return
            carpeta = os.path.join(BASE, "reglamentos", tid)
            os.makedirs(carpeta, exist_ok=True)
            if not any(t.get("id") == tid for t in indice["temporadas"]):
                indice["temporadas"].append(
                    {
                        "id": tid,
                        "nombre": nombre,
                        "estado": str(p.get("estado", "datos_pendientes")),
                        "fuente_principal": str(p.get("fuente", "")),
                        "url": str(p.get("url", "")),
                        "organismo": "",
                        "fecha_consulta": time.strftime("%Y-%m-%d"),
                        "ficheros": ["datos"],
                        "creado_por_admin": True,
                        "nota": "Temporada creada desde el panel de administración; "
                        "datos pendientes de cargar.",
                    }
                )
            with open(ruta_indice, "w", encoding="utf-8") as f:
                json.dump(indice, f, ensure_ascii=False, indent=1)
            js = os.path.join(carpeta, "datos.js")
            if not os.path.isfile(js):
                linea = (
                    "/* Temporada %s - datos iniciales (creado por el admin). */\n"
                    '(function () {\n  var m = MDS.regl.base("%s");\n'
                    '  m.meta = { temporada: "%s", estado: "pendiente" };\n'
                    '  MDS.regl.pendiente("%s",\n'
                    '    "Pendiente de cargar los datos de esta temporada.");\n'
                    "})();\n" % (tid, tid, tid, tid)
                )
                with open(js, "w", encoding="utf-8") as f:
                    f.write(linea)
            self._json({"ok": True, "id": tid, "carpeta": "reglamentos/" + tid})
            return

        if accion == "borrar":
            tid = str(p.get("id", ""))
            indice["temporadas"] = [
                t for t in indice["temporadas"] if t.get("id") != tid
            ]
            with open(ruta_indice, "w", encoding="utf-8") as f:
                json.dump(indice, f, ensure_ascii=False, indent=1)
            self._json({"ok": True})
            return

        self._json({"ok": True, "temporadas": indice["temporadas"]})

    # ---------- Proyectos que los usuarios autorizan a compartir ----------
    def _proyectos_leer(self):
        try:
            with open(ARCHIVO_PROYECTOS, "r", encoding="utf-8") as f:
                d = json.load(f)
            return d.get("proyectos", []) if isinstance(d, dict) else []
        except Exception:
            return []

    def _proyectos_guardar(self, lista):
        tmp = ARCHIVO_PROYECTOS + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump({"proyectos": lista}, f, ensure_ascii=False, indent=1)
        os.replace(tmp, ARCHIVO_PROYECTOS)

    def _api_proyectos(self):
        """Contrato de proyectos del usuario, para CUALQUIER cliente.

        POR QUÉ EXISTE (J16 del mapa maestro): hasta ahora el proyecto vivía
        dentro del navegador, en `localStorage`, con un techo que ya se está
        tocando (43 kB de análisis por tema de 3 minutos; un proyecto de 20–25
        temas se acerca al límite) y sin copia fuera de ese equipo. Además,
        `POST /api/proyecto/subir` no servía para esto: es la copia que ve el
        ADMINISTRADOR, con consentimiento, que es otra cosa.

        Aquí el proyecto se guarda para su dueño y solo para él. Cuatro
        operaciones, un único recurso:

          · `X-Metodo: SAVE`    guarda o sobrescribe (id del cliente)
          · `X-Metodo: LIST`    lista los suyos (solo metadatos, sin el contenido)
          · `X-Metodo: LOAD`    carga uno por id
          · `X-Metodo: DELETE`  borra uno (y con él, su audio asociado: la
            copia se borra completa; el audio de ESTE equipo no se toca)

        Convenciones que este cliente respeta y que un cliente nuevo debe leer
        antes de escribir nada:

          · El verbo va en la CABECERA `X-Metodo`, no en el método HTTP. El
            servidor no tiene `do_PUT` ni `do_DELETE`: mandar `DELETE` como
            método HTTP devuelve **501**. No es un capricho: permite que un
            cliente antiguo (que solo sabe `POST`) siga funcionando.
          · SIEMPRE `Content-Type: application/json`.
          · Toda respuesta trae `ok`; el fallo trae `error` en claro, sin
            códiagos internos, porque el mensaje puede acabar en pantalla.
          · Requiere sesión. Sin sesión, 401. No hay modo anónimo.
          · Un usuario **solo** ve los suyos: el filtro es por `usuario`, no por
            lo que pida el cliente.

        `validar_redirecciones` vuelve a mirar el destino en CADA salto de un
        «ve a otra parte». Por defecto está apagado porque no todas las rutas
        lo necesitan, y activarlo donde sí hay descargas legítimas con
        redirección las rompería. La biblioteca de catálogos lo activa: lee una
        dirección ya conocida y no necesita seguir ningún salto.
        """
        # El patrón de sesión que usa el resto del servidor (no inventé otro).
        ses = self._sesion_actual()
        if not ses:
            self._json({"ok": False, "error": _msg("sin_sesion", self.headers)}, 401)
            return
        metodo = (self.headers.get("X-Metodo") or "LIST").upper()
        quien = ses.get("usuario") or "anónimo"
        p = self._cuerpo()

        if metodo == "LIST":
            lista = mis_proyectos_de(quien)
            # Solo metadatos: la lista no tiene por qué arrastrar el proyecto
            # entero, que puede ser de varios megabytes.
            self._json(
                {
                    "ok": True,
                    "total": len(lista),
                    "proyectos": [
                        {
                            "id": x.get("id"),
                            "nombre": x.get("nombre"),
                            "temporada": (x.get("programa") or {}).get("temporada"),
                            "marco": (x.get("programa") or {}).get("marco"),
                            "modificado": x.get("modificado"),
                            "bytes": x.get("bytes"),
                            "n_temas": len(
                                ((x.get("proyecto") or {}).get("musica", {}) or {}).get(
                                    "temas"
                                )
                                or []
                            ),
                        }
                        for x in lista
                    ],
                }
            )
            return

        if metodo == "SAVE":
            datos = p.get("proyecto")
            if not isinstance(datos, dict) or not datos.get("nombre"):
                self._json(
                    {"ok": False, "error": _msg("proy_no_valido", self.headers)}, 400
                )
                return
            pid = str(datos.get("id") or "").strip()
            if not pid:
                self._json(
                    {"ok": False, "error": _msg("proy_necesita_id", self.headers)}, 400
                )
                return
            crudo = json.dumps(datos, ensure_ascii=False).encode("utf-8")
            if len(crudo) > MAX_PROYECTO:
                self._json(
                    {
                        "ok": False,
                        "error": _msg(
                            "proy_tamano_max",
                            self.headers,
                            MAX_PROYECTO // (1024 * 1024),
                        ),
                    },
                    413,
                )
                return
            ahora = time.strftime("%Y-%m-%d %H:%M:%S")
            mios = mis_proyectos_de(quien)
            previo = next((x for x in mios if x.get("id") == pid), None)
            if not previo and len(mios) >= MAX_MIS_PROYECTOS:
                # Al tope se avisa y NO se borra nada por la braza: que el
                # usuario decida. Perder un proyecto sin avisar es peor que
                # negarse a guardar uno nuevo.
                self._json(
                    {
                        "ok": False,
                        "error": _msg("proy_limite_guardados", self.headers)
                        % MAX_MIS_PROYECTOS,
                    },
                    409,
                )
                return
            entrada = {
                "usuario": quien,
                "id": pid,
                "nombre": datos.get("nombre"),
                "programa": datos.get("programa", {}),
                "modificado": ahora,
                "creado": (previo or {}).get("creado") or ahora,
                "bytes": len(crudo),
                "proyecto": datos,
            }
            # OJO: se relee la lista COMPLETA y se quita solo la entrada que se
            # sustituye. La primera versión guardaba la lista de UN usuario
            # sobre el fichero entero, así que guardar el proyecto de Bea
            # **borraba los de Ana**: pérdida de datos de otra persona, en
            # silencio. Lo cazaron las pruebas al escribir de verdad.
            todos = [
                x
                for x in mis_proyectos_leer()
                if not (x.get("usuario") == quien and x.get("id") == pid)
            ]
            todos.append(entrada)
            mis_proyectos_guardar(todos)
            self._json(
                {
                    "ok": True,
                    "id": pid,
                    "bytes": len(crudo),
                    "modificado": ahora,
                    "sustituye": bool(previo),
                    "total": len(mis_proyectos_de(quien)),
                }
            )
            return

        if metodo == "LOAD":
            pid = str(p.get("id") or "").strip()
            encontrado = next(
                (x for x in mis_proyectos_de(quien) if str(x.get("id")) == pid), None
            )
            if not encontrado:
                self._json(
                    {"ok": False, "error": _msg("proy_no_existe", self.headers)}, 404
                )
                return
            self._json(
                {
                    "ok": True,
                    "proyecto": encontrado.get("proyecto"),
                    "modificado": encontrado.get("modificado"),
                }
            )
            return

        if metodo == "DELETE":
            pid = str(p.get("id") or "").strip()
            # Borra SOLO lo suyo: filtro por usuario Y por id, y se reescribe el
            # fichero con lo que queda de todos. Guardar solo la lista del
            # usuario se llevaría por delante los proyectos de los demás.
            todos = mis_proyectos_leer()
            quedan = [
                x
                for x in todos
                if not (x.get("usuario") == quien and str(x.get("id")) == pid)
            ]
            if len(quedan) == len(todos):
                self._json(
                    {"ok": False, "error": _msg("proy_no_existe", self.headers)}, 404
                )
                return
            mis_proyectos_guardar(quedan)
            # «Borrar copia» borra la copia COMPLETA: el JSON del proyecto y
            # también su audio. Si el audio se queda, ocupa disco sin que
            # nadie pueda borrarlo, porque LIST/DELETE de audio exigen que el
            # proyecto siga existiendo. El audio de ESTE equipo no se toca.
            borrados_audio = _audio_nube_borrar_proyecto(quien, pid)
            self._json(
                {
                    "ok": True,
                    "quedan": len(mis_proyectos_de(quien)),
                    "audios_borrados": borrados_audio,
                }
            )
            return

        self._json({"ok": False, "error": _msg("proy_operacion", self.headers)}, 400)

    # ---------- Audio de proyectos asociado a cuenta (recuperación real) ----------
    def _audio_nube_dato_valido(self, valor, largo=120):
        """Identificadores internos (proyecto/audio). Nunca rutas ni bytes."""
        valor = str(valor or "").strip()
        if not valor or len(valor) > largo:
            return ""
        if not all(c.isalnum() or c in "-_:" for c in valor):
            return ""
        return valor

    def _api_audio_guardar(self, quien):
        """Sube un binario verificando cuenta, proyecto, tamaño y SHA-256."""
        try:
            largo = int(self.headers.get("Content-Length") or 0)
        except (TypeError, ValueError):
            largo = 0
        if largo <= 0:
            self._json(
                {"ok": False, "error": _msg("computo_sin_cuerpo", self.headers)}, 400
            )
            return
        if largo > MAX_AUDIO_NUBE:
            self._json(
                {
                    "ok": False,
                    "error": _msg(
                        "computo_grande", self.headers, MAX_AUDIO_NUBE // (1024 * 1024)
                    ),
                },
                413,
            )
            return

        proyecto = self._audio_nube_dato_valido(self.headers.get("X-Proyecto"))
        audio = self._audio_nube_dato_valido(self.headers.get("X-Audio"))
        nombre = urllib.parse.unquote(self.headers.get("X-Nombre") or "")[:200]
        tipo = (
            self.headers.get("X-Tipo") or self.headers.get("Content-Type") or ""
        ).strip()[:80]
        sha = str(self.headers.get("X-SHA256") or "").strip().lower()
        if not proyecto or not audio:
            self._json(
                {"ok": False, "error": _msg("aud_proy_audio_obl", self.headers)}, 400
            )
            return
        if len(sha) != 64 or any(c not in "0123456789abcdef" for c in sha):
            self._json({"ok": False, "error": _msg("aud_sha", self.headers)}, 400)
            return
        if not _audio_nube_tipo_ok(tipo):
            self._json({"ok": False, "error": _msg("aud_formato", self.headers)}, 415)
            return
        if not any(str(x.get("id") or "") == proyecto for x in mis_proyectos_de(quien)):
            self._json({"ok": False, "error": _msg("aud_no_tuyo", self.headers)}, 403)
            return

        try:
            datos = self.rfile.read(largo)
        except Exception:
            self._json({"ok": False, "error": _msg("aud_no_leer", self.headers)}, 400)
            return
        if len(datos) != largo:
            self._json(
                {"ok": False, "error": _msg("aud_incompleto", self.headers)}, 400
            )
            return
        if hashlib.sha256(datos).hexdigest() != sha:
            self._json({"ok": False, "error": _msg("aud_firma", self.headers)}, 400)
            return

        d = _audio_nube_leer()
        audios = d["usuarios"].setdefault(quien, {}).setdefault("audios", {})
        previo = next(
            (
                m
                for k, m in audios.items()
                if m.get("proyecto") == proyecto and m.get("audio") == audio
            ),
            None,
        )
        if previo and previo.get("sha256") == sha:
            self._json(
                {"ok": True, "duplicado": True, "audio": _audio_nube_publicar(previo)}
            )
            return

        file_id = (previo or {}).get("id") or secrets.token_hex(16)
        ruta = _audio_nube_ruta(file_id)
        ruta_tmp = ruta + ".part"
        try:
            os.makedirs(RUTA_AUDIO_NUBE, exist_ok=True)
            with open(ruta_tmp, "wb") as f:
                f.write(datos)
            with open(ruta_tmp, "rb") as f:
                if hashlib.sha256(f.read()).hexdigest() != sha:
                    raise IOError("la copia guardada no coincide")
            os.replace(ruta_tmp, ruta)
        except Exception:
            try:
                if os.path.isfile(ruta_tmp):
                    os.remove(ruta_tmp)
            except OSError:
                pass
            self._json(
                {"ok": False, "error": _msg("aud_no_guardar", self.headers)}, 500
            )
            return

        viejo_id = previo.get("id") if previo else None
        meta = {
            "id": file_id,
            "proyecto": proyecto,
            "audio": audio,
            "nombre": nombre or ("audio-" + audio),
            "tipo": tipo or "application/octet-stream",
            "bytes": len(datos),
            "sha256": sha,
            "subido": time.strftime("%Y-%m-%d %H:%M:%S"),
        }
        audios[file_id] = meta
        _audio_nube_guardar(d)
        if viejo_id and viejo_id != file_id:
            try:
                os.remove(_audio_nube_ruta(viejo_id))
            except OSError:
                pass
        self._json(
            {"ok": True, "duplicado": False, "audio": _audio_nube_publicar(meta)}
        )

    def _api_audio_listar(self, quien):
        p = self._cuerpo()
        proyecto = self._audio_nube_dato_valido(p.get("proyecto"))
        if not proyecto:
            self._json(
                {"ok": False, "error": _msg("aud_proy_oblig", self.headers)}, 400
            )
            return
        if not any(str(x.get("id") or "") == proyecto for x in mis_proyectos_de(quien)):
            self._json({"ok": False, "error": _msg("aud_no_tuyo", self.headers)}, 403)
            return
        d = _audio_nube_leer()
        audios = d["usuarios"].get(quien, {}).get("audios", {})
        salida = [
            _audio_nube_publicar(m)
            for k, m in audios.items()
            if m.get("proyecto") == proyecto
        ]
        self._json({"ok": True, "total": len(salida), "audios": salida})

    def _api_audio_borrar(self, quien):
        p = self._cuerpo()
        proyecto = self._audio_nube_dato_valido(p.get("proyecto"))
        ids = p.get("ids")
        if isinstance(ids, str):
            ids = [ids]
        if not isinstance(ids, list):
            ids = [p.get("audio")]
        ids = [str(x or "") for x in ids if x]
        if not proyecto or not ids:
            self._json(
                {"ok": False, "error": _msg("aud_proy_audio2", self.headers)}, 400
            )
            return
        if not any(str(x.get("id") or "") == proyecto for x in mis_proyectos_de(quien)):
            self._json({"ok": False, "error": _msg("aud_no_tuyo", self.headers)}, 403)
            return
        d = _audio_nube_leer()
        audios = d["usuarios"].get(quien, {}).get("audios", {})
        borrados = []
        for fid in list(audios):
            m = audios[fid]
            if m.get("proyecto") != proyecto:
                continue
            if (
                str(m.get("id") or "") not in ids
                and str(m.get("audio") or "") not in ids
            ):
                continue
            try:
                os.remove(_audio_nube_ruta(fid))
            except OSError:
                pass
            del audios[fid]
            borrados.append(m.get("audio"))
        _audio_nube_guardar(d)
        self._json({"ok": True, "borrados": borrados, "quedan": len(audios)})

    def _api_audio_get(self):
        ses = self._sesion_actual()
        if not ses:
            self._json({"ok": False, "error": _msg("sin_sesion", self.headers)}, 401)
            return
        quien = ses.get("usuario") or "anónimo"
        q = urllib.parse.urlparse(self.path).query
        params = urllib.parse.parse_qs(q)
        proyecto = self._audio_nube_dato_valido((params.get("proyecto") or [""])[0])
        audio = self._audio_nube_dato_valido((params.get("audio") or [""])[0])
        if not proyecto or not audio:
            self._json(
                {"ok": False, "error": _msg("aud_proy_audio_obl", self.headers)}, 400
            )
            return
        d = _audio_nube_leer()
        meta = next(
            (
                m
                for k, m in d["usuarios"].get(quien, {}).get("audios", {}).items()
                if m.get("proyecto") == proyecto and m.get("audio") == audio
            ),
            None,
        )
        if not meta:
            self._json({"ok": False, "error": _msg("aud_no_existe", self.headers)}, 404)
            return
        ruta = _audio_nube_ruta(meta.get("id"))
        try:
            n = os.path.getsize(ruta)
        except OSError:
            self._json({"ok": False, "error": _msg("aud_no_disp", self.headers)}, 404)
            return
        self.send_response(200)
        self.send_header("Content-Type", meta.get("tipo") or "application/octet-stream")
        self.send_header("Content-Length", str(n))
        self.send_header("X-Audio-SHA256", meta.get("sha256", ""))
        self.send_header("X-Audio-Bytes", str(n))
        self.send_header("X-Audio-Nombre", urllib.parse.quote(meta.get("nombre") or ""))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        try:
            with open(ruta, "rb") as f:
                shutil.copyfileobj(f, self.wfile)
        except Exception:
            # Si el cliente corta la descarga, el fichero local sigue intacto:
            # no se borra nada en el cliente desde aquí.
            pass

    def _api_computo_analisis(self):
        """Ruta de cómputo (J16): pídele al servidor que analice un audio.

        Por qué existe: el análisis nació acoplado al navegador (Web Audio),
        así que la Pi, con esa misma potencia, no servía para analizar. Esta
        es la ruta API-first que faltaba: cualquier cliente — la app de hoy,
        una PWA mañana, un móvil— puede pedir un análisis sin llevar dentro
        ni una línea del motor.

        Contrato:

          · `POST /api/computo/analisis` con `Content-Type: audio/wav` y el
            WAV entero en el cuerpo (PCM16 o float32; el análisis usa el
            CANAL 0, exactamente igual que el navegador). Como el verbo va en
            el método HTTP y el cuerpo es binario, aquí NO hay cabecera
            `X-Metodo` ni JSON: eso es del contrato de proyectos.
          · Requiere sesión, igual que `/api/proyectos`.
          · El audio NO se guarda: se analiza y se descarta (esto es
            cómputo, no almacenamiento).
          · Respuesta: `{"ok": true, "analisis": {...}, "procedencia":
            {"motor", "ejecutado_en", "runner"}}`. El `analisis` es el mismo
            objeto que devolvería el motor en el navegador — mismo código —;
            `procedencia` dice DÓNDE se calculó (servidor, runner node).
          · Errores: **401** sin sesión · **415** si el cuerpo no es WAV ·
            **400** WAV vacío o inválido · **413** más grande que MAX_AUDIO ·
            **503** `{"error": _msg("computo_sin_motor", self.headers)}` si el servidor no tiene `node`
            (la Pi de hoy está en este caso: se le avisa en claro, no se
            inventa un resultado) · **504** si tarda más de
            COMPUTO_TIMEOUT_S · **500** fallo del arnés.
        """
        if not self._sesion_actual():
            self._json({"ok": False, "error": _msg("sin_sesion", self.headers)}, 401)
            return
        ct = (self.headers.get("Content-Type") or "").split(";")[0].strip().lower()
        if ct not in (
            "audio/wav",
            "audio/x-wav",
            "audio/wave",
            "application/octet-stream",
        ):
            self._json({"ok": False, "error": _msg("computo_wav", self.headers)}, 415)
            return
        try:
            largo = int(self.headers.get("Content-Length") or 0)
        except ValueError:
            largo = 0
        if largo <= 0:
            self._json(
                {"ok": False, "error": _msg("computo_sin_audio", self.headers)}, 400
            )
            return
        if largo > MAX_AUDIO:
            # Sin leer ni un byte: un cuerpo de gigabytes no llega a la memoria.
            self._json(
                {
                    "ok": False,
                    "error": _msg(
                        "computo_grande", self.headers, MAX_AUDIO // (1024 * 1024)
                    ),
                },
                413,
            )
            return
        wav = self.rfile.read(largo)
        codigo, respuesta = computo_analizar(wav, cabeceras=self.headers)
        self._json(respuesta, codigo)

    def _api_proyecto_subir(self):
        """El usuario autoriza explícitamente (consentimiento en la app)."""
        ses = self._sesion_actual()
        if not ses:
            self._json({"ok": False, "error": _msg("sin_sesion", self.headers)}, 401)
            return
        p = self._cuerpo()
        if not p.get("consentimiento"):
            self._json(
                {"ok": False, "error": _msg("subir_sin_consentimiento", self.headers)},
                403,
            )
            return
        datos = p.get("proyecto")
        if not isinstance(datos, dict) or not datos.get("nombre"):
            self._json(
                {"ok": False, "error": _msg("proy_no_valido", self.headers)}, 400
            )
            return
        crudo = json.dumps(datos, ensure_ascii=False)
        if len(crudo.encode("utf-8")) > MAX_PROYECTO:
            self._json(
                {"ok": False, "error": _msg("subir_proyecto_grande", self.headers)}, 413
            )
            return
        quien = ses.get("usuario") or "anónimo"
        lista = self._proyectos_leer()
        lista = [
            x
            for x in lista
            if not (
                x.get("usuario") == quien and x.get("proyecto_id") == datos.get("id")
            )
        ]
        lista.append(
            {
                "usuario": quien,
                "proyecto_id": datos.get("id"),
                "nombre": datos.get("nombre"),
                "programa": datos.get("programa", {}),
                "fecha": time.strftime("%Y-%m-%d %H:%M:%S"),
                "proyecto": datos,
            }
        )
        self._proyectos_guardar(lista)
        self._json({"ok": True, "total": len(lista)})

    def _api_admin_proyectos(self):
        if not self._requiere_admin():
            self._json({"ok": False, "error": _msg("solo_admin", self.headers)}, 403)
            return
        p = self._cuerpo()
        accion = str(p.get("accion", "listar"))
        lista = self._proyectos_leer()
        if accion == "borrar":
            pid = str(p.get("proyecto_id", ""))
            who = str(p.get("usuario", ""))
            self._proyectos_guardar(
                [
                    x
                    for x in lista
                    if not (x.get("proyecto_id") == pid and x.get("usuario") == who)
                ]
            )
            self._json({"ok": True})
            return
        if accion == "borrar_todo":
            self._proyectos_guardar([])
            self._json({"ok": True})
            return
        self._json({"ok": True, "proyectos": lista})

    # ---------- Datos reglamentarios editables (capa admin) ----------
    def _ruta_admin_regl(self, temporada):
        if not re.match(r"^[0-9]{4}$", str(temporada or "")):
            return None
        return os.path.join(BASE, "reglamentos", str(temporada), "admin.json")

    def _api_admin_reglamentos_ver(self):
        if not self._requiere_admin():
            self._json({"ok": False, "error": _msg("solo_admin", self.headers)}, 403)
            return
        t = self._cuerpo().get("temporada", "")
        ruta = self._ruta_admin_regl(t)
        if not ruta:
            self._json({"ok": False, "error": _msg("ad_temporada", self.headers)}, 400)
            return
        capa = {}
        if os.path.isfile(ruta):
            try:
                with open(ruta, "r", encoding="utf-8") as f:
                    capa = json.load(f)
            except Exception:
                capa = {}
        # datos de solo lectura para pintar el editor (vienen de los .js)
        # Con doble red: `_leer_reglamentos_js` ya no lanza, y si algún día
        # vuelve a hacerlo por una causa nueva, la ruta responde con un error
        # claro en JSON en lugar de un Traceback que deja el panel en blanco.
        try:
            base = self._leer_reglamentos_js(t)
        except Exception as e:
            self._json(
                {
                    "ok": False,
                    "error": _msg("ad_regl_no_leer", self.headers, t, type(e).__name__),
                },
                500,
            )
            return
        self._json(
            {
                "ok": True,
                "temporada": t,
                "capa": capa,
                "base": base,
                "avisos": base.get("avisos", []),
            }
        )

    def _leer_reglamentos_js(self, temporada):
        """Extrae modalidades/programas/duraciones de los ficheros .js.

        POR QUÉ SE LEE EN BYTES (defecto real, visto en producción): aquí se
        hacía `open(..., encoding="utf-8").read()` y sólo se capturaba
        `OSError`. Un `.js` guardado con una codificación que no es UTF-8 (por
        ejemplo latin-1, que es lo que usa TextEdit en macOS según el ajuste)
        hacía que `read()` soltase `UnicodeDecodeError`, que es `ValueError` y
        NO `OSError`: la excepción se escapaba y tumbaba
        `POST /api/admin/reglamentos`, dejando el panel de reglamentos sin
        abrir. Pasó una vez, justo después de guardar normativa.

        También vale para un fichero a medio escribir (copiado por Samba o
        por un editor que escribe en su sitio): leer bytes nunca falla por
        codificación, así que una escritura parcial no puede tumbar la ruta.

        No se callan los problemas: cada fichero que no se puede usar queda
        anotado en `avisos`, y el endpoint lo devuelve para que se vea en el
        panel en lugar de desaparecer sin más.
        """
        carpeta = os.path.join(BASE, "reglamentos", str(temporada))
        salida = {"modalidades": {}, "avisos": []}
        if not os.path.isdir(carpeta):
            return salida
        try:
            nombres = sorted(os.listdir(carpeta))
        except OSError as e:
            salida["avisos"].append("no se pudo listar la carpeta (%s)" % e)
            return salida
        candidatos = 0
        leidos = 0
        for nombre in nombres:
            if not nombre.endswith(".js") or nombre == "admin.js":
                continue
            if nombre.endswith(
                (".tmp", ".part", "~", ".swp", ".bak")
            ) or nombre.startswith(".#"):
                # Restos de una escritura en curso o de un editor: no son
                # reglamentos y no deben interpretarse a medias.
                continue
            candidatos += 1
            ruta = os.path.join(carpeta, nombre)
            try:
                with open(ruta, "rb") as f:
                    bruto = f.read()
            except OSError as e:
                # Permisos, o el fichero se está reemplazando en ese instante.
                salida["avisos"].append(
                    "no se pudo leer %s (%s); se usa el resto" % (nombre, e)
                )
                continue
            try:
                txt = bruto.decode("utf-8")
            except UnicodeDecodeError:
                try:
                    # latin-1 acepta cualquier byte: el fichero se lee entero
                    # en lugar de perderse la modalidad completa.
                    txt = bruto.decode("latin-1")
                    salida["avisos"].append(
                        "%s no está en UTF-8; se leyó como latin-1 "
                        "(conviene guardarlo en UTF-8)" % nombre
                    )
                except UnicodeDecodeError:
                    txt = bruto.decode("utf-8", "replace")
                    salida["avisos"].append(
                        "%s no se pudo descifrar; se omitió" % nombre
                    )
                    continue
            leidos += 1
            mod = re.search(r"m\.modalidades\.([A-Za-z_]+)\s*=", txt)
            if not mod:
                continue
            mid = mod.group(1)
            # bloques por programa: se corta el texto en cada marcador
            marcas = list(
                re.finditer(r"(corto|largo|style_dance|free_dance|unico)\s*:\s*\{", txt)
            )
            progs = {}
            for i, pm in enumerate(marcas):
                pid = pm.group(1)
                fin = marcas[i + 1].start() if i + 1 < len(marcas) else len(txt)
                bloque = txt[pm.end() : fin]
                cats = {}
                for cm in re.finditer(
                    r'"([A-Za-zÁÉÍÓÚáéíóúñÑ ]{3,20})"\s*:\s*d\((\d+(?:\.\d+)?)\s*,\s*(\d+(?:\.\d+)?)\)',
                    bloque,
                ):
                    cats[cm.group(1).strip()] = {
                        "objetivo_s": float(cm.group(2)),
                        "tolerancia_s": float(cm.group(3)),
                    }
                if cats:
                    progs[pid] = cats
            salida["modalidades"][mid] = progs
        if candidatos and not leidos:
            # Ninguno de los ficheros se pudo interpretar. Se dice claro: un
            # panel vacío y sin explicación parecería «aquí no hay reglas».
            salida["avisos"].append(
                "ningún fichero de reglamentos de %s se pudo interpretar" % temporada
            )
        return salida

    def _api_admin_reglamentos_guardar(self):
        if not self._requiere_admin():
            self._json({"ok": False, "error": _msg("solo_admin", self.headers)}, 403)
            return
        p = self._cuerpo()
        t = str(p.get("temporada", ""))
        ruta = self._ruta_admin_regl(t)
        if not ruta:
            self._json({"ok": False, "error": _msg("ad_temporada", self.headers)}, 400)
            return
        capa = p.get("capa")
        if capa is not None and not isinstance(capa, dict):
            self._json({"ok": False, "error": _msg("ad_estructura", self.headers)}, 400)
            return
        if p.get("borrar"):
            if os.path.isfile(ruta):
                os.remove(ruta)
            self._json({"ok": True, "borrada": True})
            return
        capa = capa or {}
        capa["temporada"] = t
        capa["actualizado"] = time.strftime("%Y-%m-%d %H:%M:%S")
        # validación suave de la parte de duraciones
        for mid, progs in (capa.get("duracion") or {}).items():
            for pid, cats in (progs or {}).items():
                for cat, v in (cats or {}).items():
                    for k in ("objetivo_s", "tolerancia_s"):
                        if v.get(k) is not None:
                            try:
                                v[k] = float(v[k])
                            except (TypeError, ValueError):
                                self._json(
                                    {
                                        "ok": False,
                                        "error": _msg(
                                            "ad_duracion", self.headers, mid, pid, cat
                                        ),
                                    },
                                    400,
                                )
                                return
        os.makedirs(os.path.dirname(ruta), exist_ok=True)
        tmp = ruta + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(capa, f, ensure_ascii=False, indent=1)
        os.replace(tmp, ruta)
        self._json({"ok": True, "actualizado": capa["actualizado"]})

    # ---------- SMTP (Gmail u otro): configurado por el admin ----------
    def _api_admin_smtp_ver(self):
        if not self._requiere_admin():
            self._json({"ok": False, "error": _msg("solo_admin", self.headers)}, 403)
            return
        cfg = smtp_leer()
        if not cfg:
            self._json({"ok": True, "configurado": False})
            return
        self._json(
            {
                "ok": True,
                "configurado": True,
                "host": cfg.get("host", ""),
                "port": cfg.get("port", 465),
                "user": cfg.get("user", ""),
                "from": cfg.get("from", ""),
                # Qué variante se va a usar (la UI lo enseña: adivinar y
                # fallar es lo que hacía imposible diagnosticar esto).
                "modo": smtp_modo(cfg),
                "modo_guardado": cfg.get("modo", ""),
                "verificado": bool(cfg.get("verificado")),
                "verificado_en": cfg.get("verificado_en") or "",
                "verificado_error": cfg.get("verificado_error", ""),
            }
        )

    def _api_admin_correo_plantillas(self):
        """Las plantillas de correo y el remitente, para el cuadro.

        Salen del servidor a propósito: si estuvieran escritas también en el
        JavaScript, cada cambio de texto obligaría a tocar los dos sitios y
        tarde o temprano divergirían.

        Con `idioma` se devuelven en ese idioma (por defecto español)."""
        if not self._requiere_admin():
            self._json({"ok": False, "error": _msg("solo_admin", self.headers)}, 403)
            return
        p = self._cuerpo()
        idioma = str(p.get("idioma") or "es").strip()
        if idioma not in IDIOMAS_CORREO:
            idioma = "es"
        cfg = smtp_leer() or {}
        plantas = {}
        for tipo in PLANTILLAS_CORREO:
            plantas[tipo] = plantilla_correo(tipo, idioma)
        self._json(
            {
                "ok": True,
                "plantillas": plantas,
                "idioma": idioma,
                "idiomas": list(IDIOMAS_CORREO),
                "remitente": correo_remitente_visible(cfg),
                "configurado": bool(cfg),
            }
        )

    def _api_admin_correo_previa(self):
        """Vista previa del correo: exactamente lo que va a recibir el
        destinatario, sin enviar nada.

        El administrador escribe el mensaje en un cuadro de texto y no tiene
        forma de saber si las listas, los emojis o el botón quedan bien hasta
        que ya ha salido el correo. Aquí se construye el mismo HTML que se
        manda (mismo envoltorio, mismo botón, mismo pie de baja) y se devuelve
        para que el cliente lo enseñe.

        Cuerpo esperado (todo opcional salvo el texto):
          {"titular": "...", "texto": "...", "idioma": "es", "tipo": "novedades"}
        """
        if not self._requiere_admin():
            self._json({"ok": False, "error": _msg("solo_admin", self.headers)}, 403)
            return
        p = self._cuerpo()
        idioma = str(p.get("idioma") or "es").strip()
        if idioma not in IDIOMAS_CORREO:
            idioma = "es"
        titular = str(p.get("titular") or "").strip()
        texto = str(p.get("texto") or "")
        tipo = str(p.get("tipo") or "").strip()
        if not texto.strip():
            self._json(
                {"ok": False, "error": _msg("ad_escribe_antes", self.headers)}, 400
            )
            return
        # El nombre se sustituye por uno de ejemplo: es una previsualización,
        # no un envío, y así se ve cómo queda el saludo real.
        texto = texto.replace("[Nombre del usuario]", TEXTO_PREVIA_NOMBRE)
        base = url_publica(self.headers)
        pie = PIE_BAJA.get(idioma) or PIE_BAJA["es"]
        # El enlace de baja de la vista previa es genérico a propósito: no se
        # genera ningún token (no hay cuenta a la que apuntar) y así nadie
        # puede usar una previsualización para darse de baja de verdad.
        enlace = base + "/baja-correo?t=" + ("0" * 32)
        # Vista previa: el enlace de ejemplo NO funciona (Albert, 19/12/2026).
        texto_final = texto + pie + enlace + "\n"
        texto_final += "(vista previa: el enlace de baja no funciona aqui)\n"
        boton = None
        if tipo == "novedades":
            boton = {
                "texto": BOTON_NOVEDADES.get(idioma) or BOTON_NOVEDADES["es"],
                "url": base,
            }
        html = correo_html(
            titular, texto_final, base + "/img/icono-64.png", idioma, boton=boton
        )
        self._json(
            {
                "ok": True,
                "html": html,
                "asunto": str(p.get("asunto") or ""),
                "destinos": p.get("destinos"),
            }
        )

    def _api_admin_correo_masivo(self):
        """Envía un correo a un usuario, a varios o a todos, EN COPIA OCULTA.

        El cliente solo dice A QUIÉN (uno / una lista / todos), el IDIOMA, el
        ASUNTO y el CUERPO ya montados: los destinatarios reales se resuelven
        aquí, en el servidor, para que nadie pueda colar direcciones ajenas
        por la API.

        Quien se haya dado de BAJA de los avisos queda fuera automáticamente,
        y se le dice al administrador cuántos han sido y quiénes.

        Cuerpo esperado:
          {"modo": "uno"|"varios"|"todos", "idioma": "es",
           "usuario": "nombre", "usuarios": [...],
           "asunto": "...", "cuerpo": "...", "titular": "Novedades"}
        """
        if not self._requiere_admin():
            self._json({"ok": False, "error": _msg("solo_admin", self.headers)}, 403)
            return
        p = self._cuerpo()
        modo = str(p.get("modo") or "todos").strip()
        idioma = str(p.get("idioma") or "es").strip()
        if idioma not in IDIOMAS_CORREO:
            idioma = "es"
        asunto = str(p.get("asunto") or "").strip()
        cuerpo = str(p.get("cuerpo") or "")
        titular = str(p.get("titular") or "").strip()
        # El TIPO de mensaje (novedades / errores / reinicios) lo manda el
        # cliente y decide si el correo lleva botón corporativo. Si no viene
        # (cliente antiguo), se deduce del titular para no romper nada.
        tipo = str(p.get("tipo") or "").strip()
        if tipo not in PLANTILLAS_CORREO:
            tipo = ""
            for t, pl in PLANTILLAS_CORREO.items():
                if (pl.get("titular") or {}).get(
                    idioma if idioma in IDIOMAS_CORREO else "es"
                ) == titular:
                    tipo = t
                    break
        if not asunto:
            self._json({"ok": False, "error": _msg("ad_sin_asunto", self.headers)}, 400)
            return
        if not cuerpo.strip():
            self._json({"ok": False, "error": _msg("ad_sin_cuerpo", self.headers)}, 400)
            return
        usuarios = usuarios_leer()
        if isinstance(usuarios, dict):
            usuarios = usuarios.get("usuarios") or []
        # El grupo de destinatarios se saca de los DOS registros: las cuentas
        # de siempre (usuarios.json) y las creadas por correo con la prueba
        # gratuita (registro Free). Antes solo salían del primero, así que
        # quienes entraban por correo no recibían NUNCA un aviso —y tampoco
        # podían darse de baja de algo que no les llegaba—. Son cuentas de
        # verdad, con correo verificado, y se enteran igual que los demás.
        # Se trabaja sobre COPIAS: llevan una marca interna (`_reg`) qué no
        # debe colarse al fichero al guardar.
        pool = []
        sin_verificar = 0
        # Fuera las cuentas que no son de nadie: las BORRADAS ya no existen y
        # las BLOQUEADAS tienen la puerta cerrada (abuso, impago, lo que sea).
        # Escribirles un aviso de la app no les sirve de nada y a veces molesta.
        for u in usuarios:
            if (u.get("estado") or "activo") in ("borrado", "bloqueado"):
                continue
            c = dict(u)
            c["_reg"] = "usuarios"
            pool.append(c)
        for uid, fu in (_free_leer().get("usuarios") or {}).items():
            if (fu.get("estado") or "activo") in ("borrado", "bloqueado"):
                continue
            # Sin verificar = registro temporal, no cuenta: alguien escribió
            # un correo para pedir la prueba y no terminó (no llegó a teclear
            # el código). No tiene acceso a nada, así que no recibe avisos:
            # mandarle uno sería escribir a una dirección que no ha demostrado
            # ser suya. Se cuenta aparte para que el administrador sepa por
            # qué el número de destinatarios es menor que el de la lista.
            if not fu.get("email_verificado"):
                sin_verificar += 1
                continue
            c = dict(fu)
            c["id"] = c.get("id") or uid
            c["_reg"] = "free"
            # En Admin estas cuentas se identifican por su correo: es lo que
            # el cliente manda al elegir destinatario.
            correo = _free_email_normal(c.get("email"))
            c["usuario"] = correo
            c["email"] = correo
            pool.append(c)
        if modo == "uno":
            uno = str(p.get("usuario") or "").strip().lower()
            elegidos = [u for u in pool if (u.get("usuario") or "").lower() == uno]
        elif modo == "varios":
            poner = set(str(x).lower() for x in (p.get("usuarios") or []))
            elegidos = [u for u in pool if (u.get("usuario") or "").lower() in poner]
        else:
            elegidos = pool
        if not elegidos:
            self._json(
                {
                    "ok": False,
                    "error": _msg("ad_sin_usuarios", self.headers),
                    "sin_verificar": sin_verificar,
                },
                400,
            )
            return
        # Con correo válido y sin haber pedido la baja de avisos.
        con_correo, sin_correo, dados_baja, baja_desde = [], [], [], {}
        for u in elegidos:
            if u.get("baja_correo"):
                nombre = u.get("usuario") or u.get("email") or "?"
                dados_baja.append(nombre)
                baja_desde[nombre] = _baja_correo_texto(u)
                continue
            vale, _motivo = correo_destino_valido(u.get("email"))
            if vale:
                con_correo.append(u)
            else:
                sin_correo.append(u.get("usuario") or u.get("email") or "?")
        if not con_correo:
            self._json(
                {
                    "ok": False,
                    "error": _msg("ad_ninguno_correo", self.headers),
                    "sin_correo": sin_correo,
                    "baja_correo": dados_baja,
                    "baja_desde": baja_desde,
                    "sin_verificar": sin_verificar,
                },
                400,
            )
            return
        # UN MENSAJE POR PERSONA, CON SU ENLACE DE BAJA.
        #
        # Antes los envíos a varios iban en copia oculta con un enlace GENÉRICO
        # al pie, así que darse de baja exigía entrar con la cuenta en el
        # navegador: para la mitad de los destinatarios (los que no están
        # dentro de la app) era no poder hacerlo. Y el enlace único de toda la
        # tanda servía igual para dar de baja a otro.
        #
        # Ahora cada destinatario recibe SU correo, con SU token, y solo puede
        # cambiar SU suscripción. La privacidad se mantiene —y mejora—: no hay
        # lista de direcciones en ningún sobre, cada mensaje va a una sola.
        pie = PIE_BAJA.get(idioma) or PIE_BAJA["es"]
        base = url_publica(self.headers)
        logo = base + "/img/icono-64.png"
        items = []
        for u in con_correo:
            reg = u.get("_reg") or "usuarios"
            tok = _token_baja_generico(u, reg)
            enlace = (base + "/baja-correo?t=" + tok) if tok else base + "/"
            # [Nombre del usuario]: al ser un correo por persona, el hueco se
            # resuelve siempre con su nombre de verdad (para las cuentas por
            # correo, la parte izquierda del arroba), no con un «Hola» genérico.
            texto = cuerpo.replace(
                "[Nombre del usuario]", _nombre_para_saludo(u)
            ).replace("[Nombre del usuario],", ",")
        texto_final = texto + pie + enlace + "\n"
        # El botón corporativo solo en las novedades: en una caída o en un
        # mantenimiento no hay nada que el usuario pueda pulsar.
        boton = None
        if tipo == "novedades":
            boton = {
                "texto": BOTON_NOVEDADES.get(idioma) or BOTON_NOVEDADES["es"],
                "url": base,
            }
        items.append(
                {
                    "email": u.get("email"),
                    "cuerpo": texto_final,
                    "html": correo_html(
                        titular, texto_final, logo, idioma, boton=boton
                    ),
                }
            )
        enviados, fallos = correo_enviar_individual_lote(items, asunto)
        self._json(
            {
                "ok": enviados > 0 and not fallos,
                "enviados": enviados,
                "total_elegidos": len(elegidos),
                "total_destinos": len(con_correo),
                "fallos": [{"email": e, "motivo": m} for e, m in fallos],
                "sin_correo": sin_correo,
                "baja_correo": dados_baja,
                "baja_desde": baja_desde,
                "sin_verificar": sin_verificar,
                "detalle": "; ".join(m for _e, m in fallos)[:400],
            }
        )

    def _api_baja_correo(self):
        """Da de baja —o vuelve a dar de alta— los avisos por correo.

        Es una acción PÚBLICA: no hay sesión. La autorización es el token que
        lleva el enlace del pie de los avisos, y con él solo se puede cambiar
        ESA cuenta. El resultado se guarda en `baja_correo` dentro de
        usuarios.json, que es exactamente lo que consulta el envío masivo para
        dejar fuera a quien no quiere correos.

        Llega de un formulario HTML (`application/x-www-form-urlencoded`), así
        que el cuerpo se lee CRUDO: `_cuerpo()` solo entiende JSON y se lo
        tragaría, dejando el formulario vacío y la baja sin hacer.
        """
        try:
            largo = int(self.headers.get("Content-Length") or 0)
        except ValueError:
            largo = 0
        crudo = (
            self.rfile.read(largo).decode("utf-8", "replace")
            if 0 < largo <= 4096
            else ""
        )
        campos = urllib.parse.parse_qs(crudo or "")
        tok = (campos.get("t") or [""])[0].strip()
        accion = (campos.get("accion") or [""])[0].strip().lower()
        t = TEXTOS_BAJA.get(_idioma_navegador(self.headers)) or TEXTOS_BAJA["es"]
        registro, _clave, u = _cuenta_por_token(tok)
        if not u:
            # Token que no existe (o caducado): se dice y no se toca nada.
            self._html(
                _html_baja_correo(tok, t["mal"], True, _idioma_navegador(self.headers))
            )
            return
        dar_baja = accion != "alta"
        if bool(u.get("baja_correo")) != dar_baja:
            # En el historial: lo hizo el propio dueño de la cuenta, desde el
            # enlace del correo. No hace falta iniciar sesión para eso —el
            # token ya demuestra que es su enlace—, pero el cambio queda
            # registrado igual que si lo hubiera hecho el administrador.
            if not _marcar_baja_correo(
                registro,
                _clave,
                dar_baja,
                origen="enlace",
                quien=_nombre_para_saludo(u),
            ):
                self._html(
                    _html_baja_correo(
                        tok, t["mal"], True, _idioma_navegador(self.headers)
                    )
                )
                return
        self._html(
            _html_baja_correo(
                tok,
                t["hecho_baja"] if dar_baja else t["hecho_alta"],
                False,
                _idioma_navegador(self.headers),
            )
        )

    def _api_admin_smtp_guardar(self):
        if not self._requiere_admin():
            self._json({"ok": False, "error": _msg("solo_admin", self.headers)}, 403)
            return
        p = self._cuerpo()
        host = str(p.get("host", "")).strip()
        user = str(p.get("user", "")).strip()
        # Gmail muestra las contrasenas de aplicacion en grupos de 4 con
        # espacios: si se copian asi, el login falla. Se limpian solos.
        clave = re.sub(r"\s+", "", str(p.get("password", "")))
        if not host or not user or not clave:
            self._json({"ok": False, "error": _msg("ad_smtp", self.headers)}, 400)
            return
        try:
            port = int(p.get("port") or 465)
        except (TypeError, ValueError):
            port = 465
        modo = str(p.get("modo", "")).strip().lower()
        if modo not in ("ssl", "starttls"):
            modo = ""
        cfg = {
            "host": host,
            "port": port,
            "user": user,
            "password": clave,
            "from": str(p.get("from", "")).strip() or user,
            "modo": modo,
        }
        if not modo:
            cfg["modo"] = smtp_modo(cfg)
        # Cambia host, puerto o contraseña → lo que estaba «verificado» ya no se
        # puede dar por bueno. Sin esto, el panel seguiría diciendo «verificado»
        # con una configuración nueva que nadie ha probado.
        cfg["verificado"] = False
        cfg["verificado_en"] = None
        cfg["verificado_error"] = ""
        tmp = ARCHIVO_SMTP + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump(cfg, f, ensure_ascii=False, indent=1)
        try:
            os.chmod(tmp, 0o600)
        except OSError:
            pass
        os.replace(tmp, ARCHIVO_SMTP)
        self._json({"ok": True})

    def _api_admin_smtp_test(self):
        if not self._requiere_admin():
            self._json({"ok": False, "error": _msg("solo_admin", self.headers)}, 403)
            return
        p = self._cuerpo()
        cfg = smtp_leer()
        if not cfg:
            self._json({"ok": False, "error": _msg("ad_smtp_no", self.headers)}, 400)
            return
        destino = str(p.get("destino", "")).strip() or cfg.get("user", "")
        ok, det = correo_enviar(
            destino,
            "[SkateDS] Prueba de email",
            "Prueba de envío de SkateDS.\nSi lees esto, el email "
            "funciona: así se enviarán las claves Pro a los usuarios.",
        )
        # D4: una prueba es una prueba, y su resultado se guarda con fecha.
        smtp_estado_guardar(ok, det if not ok else "")
        self._json({"ok": ok, "error": det, "destino": destino, "modo": smtp_modo(cfg)})

    # ---------- Pro: solicitudes, claves ligadas a dispositivo, emails ----------
    def _api_pro_solicitar(self):
        p = self._cuerpo()
        email = str(p.get("email", "")).strip().lower()
        politica = bool(p.get("politica"))
        if not re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]+$", email):
            self._json({"ok": False, "error": _msg("pro_email", self.headers)}, 400)
            return
        if not politica:
            self._json(
                {"ok": False, "error": _msg("pro_privacidad", self.headers)}, 400
            )
            return
        lista = pro_leer()
        # si ya existe una solicitud pendiente/pagada de ese email, no duplicar
        if any(
            s.get("email") == email and s.get("estado") in ("pendiente", "pagada")
            for s in lista
        ):
            self._json({"ok": False, "error": _msg("pro_ya", self.headers)}, 409)
            return
        cfg = config_leer()
        solicitud = {
            "email": email,
            "fecha": time.strftime("%Y-%m-%d %H:%M:%S"),
            "estado": "pendiente",
            "clave": None,
            "dispositivo": None,
            "activa": None,
            "revocada": None,
        }
        lista.append(solicitud)
        pro_guardar(lista)
        # aviso al administrador (si hay SMTP)
        ok_mail, det = correo_enviar(
            email,  # el admin recibe en su propio correo (el from)
            "[SkateDS] Nueva solicitud Pro de " + email,
            "Solicitud Pro recibida.\nEmail: "
            + email
            + "\nFecha: "
            + solicitud["fecha"]
            + "\n\nPara confirmar el pago y generar la clave, entra en el panel de "
            "administración de SkateDS.",
        )
        instrucciones = (
            "Solicitud registrada. Para completar tu acceso Pro:\n"
            "1. Envía "
            + cfg.get("pro_precio", "15 €/año")
            + " por Bizum al número que te indicaremos, con el concepto exacto:\n"
            "   «bizum de " + email + "»\n"
            "2. Cuando el administrador confirme tu pago, recibirás tu clave Pro "
            "por email.\n"
            "3. Introduce la clave en la app para activar tu Pro (365 días, un solo "
            "dispositivo)."
        )
        self._json(
            {
                "ok": True,
                "instrucciones": instrucciones,
                "bizum_visible": bool(cfg.get("bizum_telefono")),
                "aviso_admin": ok_mail,
            }
        )

    def _api_admin_pro_listar(self):
        if not self._requiere_admin():
            self._json({"ok": False, "error": _msg("solo_admin", self.headers)}, 403)
            return
        lista = []
        for s in pro_leer():
            copia = dict(s)
            copia.pop("clave_hash", None)
            copia["clave"] = _clave_para_mostrar(s)
            lista.append(copia)
        self._json({"ok": True, "solicitudes": lista})

    def _api_admin_pro_confirmar(self):
        if not self._requiere_admin():
            self._json({"ok": False, "error": _msg("solo_admin", self.headers)}, 403)
            return
        p = self._cuerpo()
        email = str(p.get("email", "")).strip().lower()
        lista = pro_leer()
        sol = next((s for s in lista if s.get("email") == email), None)
        if not sol:
            self._json(
                {"ok": False, "error": _msg("ad_solicitud_no", self.headers)}, 404
            )
            return
        if sol.get("estado") == "pagada" and (sol.get("clave_hash") or sol.get("clave")):
            # La clave ya no se guarda: no se puede volver a mostrar.
            self._json({"ok": True, "clave": None, "ya_existente": True,
                        "clave_pista": _clave_para_mostrar(sol)})
            return
        clave = "MDS-" + secrets.token_hex(8).upper()
        sol["estado"] = "pagada"
        sol["clave"] = None
        sol["clave_hash"] = _hash_secreto(clave)
        sol["clave_pista"] = _pista_clave(clave)
        sol["pagada"] = time.strftime("%Y-%m-%d %H:%M:%S")
        pro_guardar(lista)
        cfg = config_leer()
        ok_mail, det = correo_enviar(
            email,
            "[SkateDS] Tu clave Pro",
            "¡Gracias por tu pago!\n\nTu clave Pro de SkateDS es:\n\n"
            + clave
            + "\n\nPara activarla: abre SkateDS, entra con tu cuenta, "
            "ve a «Activar Pro» e introduce la clave.\n\n"
            "La clave es de un solo uso y dispositivo, y dura 365 días.\n\n"
            "Si no reconoces este pago, contacta con el administrador.",
        )
        self._json(
            {"ok": True, "clave": clave, "email_enviado": ok_mail, "detalle_email": det}
        )

    def _api_admin_pro_reenviar(self):
        if not self._requiere_admin():
            self._json({"ok": False, "error": _msg("solo_admin", self.headers)}, 403)
            return
        p = self._cuerpo()
        email = str(p.get("email", "")).strip().lower()
        lista = pro_leer()
        sol = next((s for s in lista if s.get("email") == email), None)
        if not sol or not (sol.get("clave_hash") or sol.get("clave")):
            self._json(
                {"ok": False, "error": _msg("ad_sin_clave_email", self.headers)}, 404
            )
            return
        # Solo se guarda la huella: la clave no se puede reenviar. Si el
        # cliente la perdió, se revoca y se le crea otra.
        self._json(
            {"ok": False, "email_enviado": False,
             "error": "la clave ya no se guarda y no se puede reenviar: "
                      "revócala y crea otra para este cliente"},
            400,
        )

    def _api_clave_pro_activar(self):
        clave_bloqueo = "pro:" + self._ip_cliente()
        if _bloqueado(clave_bloqueo):
            self._json(
                {"ok": False, "error": _msg("login_intentos", self.headers)}, 429
            )
            return
        p = self._cuerpo()
        clave = str(p.get("clave", "")).strip()
        dispositivo = str(p.get("dispositivo", "")).strip()
        if not clave or not dispositivo:
            self._json({"ok": False, "error": _msg("clave_sin", self.headers)}, 400)
            return
        info = clave_pro_buscar(clave)
        if not info or not info.get("pagada"):
            _anotar_fallo(clave_bloqueo)
            self._json(
                {"ok": False, "error": _msg("clave_no_valida", self.headers)}, 401
            )
            return
        ok, mot = clave_pro_activar_registro(info, dispositivo)
        if not ok:
            estado = 401 if "revocada" in mot else 403
            self._json({"ok": False, "error": mot}, estado)
            return
        self._json(
            {
                "ok": True,
                "rol": "pro",
                "dias": 365,
                "activa": info.get("activa") or "",
                # De dónde sale la clave: ayuda a entender por qué una sí y
                # otra no, sin tener que mirar ficheros.
                "origen": info.get("origen"),
            }
        )

    def _api_clave_pro_estado(self):
        clave_bloqueo = "pro:" + self._ip_cliente()
        if _bloqueado(clave_bloqueo):
            self._json(
                {"ok": False, "error": _msg("login_intentos", self.headers)}, 429
            )
            return
        p = self._cuerpo()
        clave = str(p.get("clave", "")).strip()
        dispositivo = str(p.get("dispositivo", "")).strip()
        info = clave_pro_buscar(clave)
        if not info or not info.get("pagada") or info.get("revocada"):
            _anotar_fallo(clave_bloqueo)
            self._json(
                {"ok": False, "error": _msg("clave_no_valida2", self.headers)}, 401
            )
            return
        if info.get("dispositivo") != dispositivo:
            self._json(
                {"ok": False, "error": _msg("clave_otro_disp", self.headers)}, 403
            )
            return
        self._json(
            {
                "ok": True,
                "rol": "pro",
                "dias": 365,
                "activa": info.get("activa") or "",
                "origen": info.get("origen"),
            }
        )

    # ---------- HTTP ----------
    def do_GET(self):
        ruta = self.path.split("?")[0]
        # Acceso con proveedores externos. Van ANTES de la comprobación de
        # sesión: la vuelta del proveedor llega sin cookie, y quien está
        # empezando el acceso todavía no ha entrado.
        if ruta.startswith("/api/oidc/") and ruta.endswith("/empezar"):
            prov = ruta[len("/api/oidc/") : -len("/empezar")]
            if prov in OIDC_PROVEEDORES:
                self._api_oidc_empezar(prov)
                return
        if ruta.startswith("/api/oidc/") and ruta.endswith("/callback"):
            prov = ruta[len("/api/oidc/") : -len("/callback")]
            if prov in OIDC_PROVEEDORES:
                self._api_oidc_callback(prov)
                return
        if ruta == "/api/admin/drive/callback":
            # Vuelta de Google OAuth para las copias. Tiene que estar AQUÍ, en
            # GET: el proveedor devuelve al navegador con una redirección, y un
            # redirect es siempre GET. Estar solo en POST significaba que la
            # vuelta caía en el servidor de ficheros (303 a "/" sin sesión, o
            # «no encontrado» con sesión) y el usuario veía el error sin que
            # nada se hubiera autorizado. Sin sesión a propósito: la garantía
            # es el `state`, no la cookie (ver _api_admin_drive_callback).
            self._api_admin_drive_callback()
            return
        if ruta == "/api/oidc/estado":
            # SIN sesión a propósito: es información pública (qué proveedores
            # hay y si están listos). La pantalla de entrada la pide con GET
            # (`fetch` sin método), y antes solo estaba en POST: el GET se
            # comía un 303 y el grupo de accesos externos no se pintaba
            # NUNCA, ni Google ni Microsoft. Ahora se contesta en los dos.
            self._api_oidc_estado()
            return
        if ruta == "/api/novedades":
            # Sin sesión a propósito: el aviso de novedades tiene que poder
            # salirle a CUALQUIERA que entre, tambien sin cuenta. Da la
            # version publicada, los segundos configurados por el
            # administrador y las notas de cada version.
            self._api_novedades()
            return
        if ruta == "/baja-correo":
            # SIN SESIÓN A PROPÓSITO: la llega quien pincha el enlace del pie
            # de un aviso, es decir alguien que tiene correo pero que muy
            # probablemente NO está dentro de la app en ese momento. Si esta
            # ruta cayera en la compuerta de sesión, el enlace acababa en la
            # pantalla de entrada y la baja no se podía hacer: el pie del
            # correo prometía una cosa que el servidor impedía.
            # El token viaja en la dirección (?t=...), que es como llega
            # desde el pie del correo.
            _q = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query or "")
            self._html(
                _html_baja_correo(
                    (_q.get("t") or [""])[0], idioma=_idioma_navegador(self.headers)
                )
            )
            return
        if ruta == "/api/certificado":
            # Sin sesión a propósito (ver la nota en do_POST): lo lee el
            # sensor de Home Assistant para la tarjeta del panel.
            cert = estado_certificado(self.headers)
            self._json(
                {
                    "ok": True,
                    "caduca": cert["caduca"],
                    "dias": cert["dias"],
                    "vigente": cert["vigente"],
                    "dominios": cert["dominios"],
                    "aviso": cert["aviso"],
                    "ssl_montada": os.path.isfile("/ssl/fullchain.pem"),
                    "carpetas": carpetas_tls(),
                }
            )
            return
        if not self._sesion_actual():
            if ruta in ("/", "/index.html", "/login"):
                # Para diagnóstico: si la carpeta /ssl está montada, la app
                # usa el certificado que renueva DuckDNS solo.
                self._html(
                    _html_login(
                        crear=not leer_acceso(), idioma=_idioma_navegador(self.headers)
                    )
                )
                return
            # Los archivos estáticos (JS, CSS, imágenes, fuentes) se sirven sin sesión
            # El manifest y los iconos se piden SIN sesión: los necesita la
            # pantalla de entrada, que es justo lo que se ve antes de entrar.
            # Sin esto, <link rel="manifest"> se comía un 303 a "/" y el
            # navegador decía «Manifest: Syntax error».
            #
            # /manual/ va SIN SESIÓN A PROPÓSITO: el manual no enseña nada
            # privado (los datos de proyecto viven en el navegador de cada
            # persona) y consultarlo desde el móvil antes de entrar es justo
            # lo que se espera de un manual. Lo que depende del rol —el
            # capítulo de Administración— lo decide /api/rol, que SÍ exige
            # sesión: sin sesión confirmada, el manual se abre sin ese
            # capítulo. Se añade también /version.txt, que es solo un número
            # y lo lee la cabecera del manual para decir qué versión documenta.
            if ruta.split("?")[0].startswith(
                (
                    "/img/",
                    "/favicon",
                    "/js/",
                    "/css/",
                    "/fonts/",
                    "/webfonts/",
                    "/manual/",
                )
            ) or ruta.split("?")[0] in (
                "/manifest.webmanifest",
                "/sw.js",
                "/version.txt",
            ):
                pass
            else:
                self._redirigir("/")
                return
        if ruta == "/api/admin/normativa/registro":
            # Descarga del registro entero para poder auditarlo fuera de la
            # app. Va por GET porque se abre con un enlace normal, pero exige
            # sesión de administrador igual que todo lo demás de admin.
            self._api_admin_normativa_registro()
            return
        # Importador desde URL: los dos puntos de consulta. Van por GET porque
        # el navegador los pide solo, con su identificador en la dirección, y
        # ninguno acepta una URL: el trabajo se creó antes, en el POST. La
        # sesión ya está comprobada más arriba, en el bloque general.
        if ruta == "/api/importar-url/estado":
            self._api_importar_url_estado()
            return
        if ruta == "/api/importar-url/info":
            self._api_importar_url_info()
            return
        if ruta == "/api/importar-url/cancelar":
            self._api_importar_url_cancelar()
            return
        if ruta == "/api/importar-url/archivo":
            self._api_importar_url_archivo()
            return
        # Catálogo de modelos que hay AHORA (§8). Es solo lectura y solo
        # para administrador (se comprueba dentro): sirve para mirar qué
        # puede elegir el orquestador sin tener que mirar el disco.
        if ruta == "/api/ia/catalogo":
            self._ia_catalogo()
            return
        # Estado del generador de audio del Compositor: SOLO LECTURA y no
        # sale a la red. Dice si hay clave o no, para que la interfaz pinte
        # el estado real en vez de prometer.
        if ruta == "/api/compositor/ia/estado":
            self._api_compositor_ia_estado()
            return
        # Estado de IA en tiempo real: SOLO LECTURA y sin llamadas externas.
        # Estaba registrado SOLO en la tabla POST, así que el administrador
        # autenticado recibía 404 y el panel decía «no se ha podido
        # verificar». Esta es la ruta GET que pinta la interfaz al abrir.
        if ruta == "/api/admin/ia/tiempo":
            self._api_admin_ia_tiempo()
            return
        if ruta == "/api/admin/ia/control":
            self._api_admin_ia_control()
            return
        if ruta == "/api/admin/flm/estado":
            self._api_admin_flm_estado()
            return
        if ruta == "/api/admin/flm/proveedores":
            self._api_admin_flm_proveedores()
            return
        if ruta == "/api/admin/flm/claves":
            self._api_admin_flm_claves()
            return
        if ruta == "/api/admin/flm/modelos":
            self._api_admin_flm_modelos()
            return
        if ruta == "/api/admin/flm/asignar":
            self._api_admin_flm_asignar()
            return
        if ruta == "/api/admin/flm/prueba/estado":
            self._api_admin_flm_prueba_estado()
            return
        # Diagnóstico del entorno (solo administrador, SOLO LECTURA): los
        # mismos datos que daría una shell (versiones, binarios, disco).
        if ruta == "/api/admin/sistema/diagnostico":
            self._api_admin_sistema_diagnostico()
            return
        # La configuración de la biblioteca se puede LEER con cualquier sesión:
        # hace falta para poder pintar el estado de las fuentes y para que quien
        # no es admin sepa si hay alguna configurada. Cambiarla es de admin, y
        # se comprueba dentro de la propia función.
        if ruta == "/api/biblioteca/config":
            self._api_biblioteca_config()
            return
        if ruta == "/api/audio":
            self._api_audio_get()
            return
        if ruta == "/":
            self.path = "/index.html"
        nombre = os.path.basename(urllib.parse.urlparse(self.path).path)
        if nombre in NUNCA_SERVIR or os.path.splitext(nombre)[1].lower() not in EXT_OK:
            self._json(
                {"ok": False, "error": _msg("clave_no_encontrado", self.headers)}, 404
            )
            return
        # La carpeta de DATOS (usuarios, claves, registros) y cualquier
        # directorio oculto NUNCA se sirven, ni con sesión: el permiso de
        # estáticos era «path empieza por /img/, /js/, /css/…» y todo lo
        # demás acababa aquí, donde solo se miraba el NOMBRE del fichero.
        # `datos/freellmapi.log` o `datos/flm_admin.json` tenían extensión
        # permitida y nombre ausente de la lista: salían a cualquier sesión.
        # Ahora se rechaza el DIRECTORIO, que es la regla que no se olvida.
        prim = urllib.parse.urlparse(self.path).path.lstrip("/").split("/")[0]
        if prim == "datos" or prim.startswith("."):
            self._json(
                {"ok": False, "error": _msg("clave_no_encontrado", self.headers)}, 404
            )
            return
        # Auditoría 2026-12-21 (rendimiento): los estáticos versionados
        # (?v=…) se cachean un año y el texto viaja comprimido. Antes todo
        # salía no-store y sin gzip (el gzip de nginx solo cubre HTML por
        # defecto): cada entrada redescargaba ~6,7 MB de JS/CSS.
        ext = os.path.splitext(nombre)[1].lower()
        if "v=" in urllib.parse.urlparse(self.path).query and ext in (
            ".js", ".mjs", ".css", ".png", ".jpg", ".jpeg", ".svg",
            ".woff", ".woff2", ".ico", ".json",
        ):
            self._cache_larga = True
        if (
            ext in (".js", ".mjs", ".css", ".html", ".json", ".txt", ".svg", ".md")
            and "gzip" in (self.headers.get("Accept-Encoding") or "")
            and not self.headers.get("Range")
            and self._servir_gzip()
        ):
            return
        super().do_GET()

    def _servir_gzip(self):
        """Sirve el fichero estático comprimido. False si no se pudo."""
        import gzip as _gzip
        import mimetypes

        ruta = self.translate_path(self.path)
        try:
            if not os.path.isfile(ruta) or os.path.getsize(ruta) > 4 * 1024 * 1024:
                return False
            with open(ruta, "rb") as f:
                crudo = f.read()
        except OSError:
            return False
        datos = _gzip.compress(crudo, compresslevel=6)
        if len(datos) >= len(crudo):
            return False
        tipo = mimetypes.guess_type(ruta)[0] or "application/octet-stream"
        if tipo.startswith("text/") or tipo in (
            "application/javascript",
            "application/json",
        ):
            tipo += "; charset=utf-8"
        self.send_response(200)
        self.send_header("Content-Type", tipo)
        self.send_header("Content-Encoding", "gzip")
        self.send_header("Vary", "Accept-Encoding")
        self.send_header("Content-Length", str(len(datos)))
        self.end_headers()
        self.wfile.write(datos)
        return True

    def _origen_ok(self):
        """CSRF: si el navegador manda Origin, tiene que ser el nuestro.

        SameSite=Lax ya frena el CSRF clásico, pero esto lo cierra también
        para subdominios y navegadores viejos. Sin Origin (curl, Home
        Assistant, clientes no navegador) se deja pasar: ahí no hay cookie
        que un tercero pueda aprovechar. El host esperado sale de Host /
        X-Forwarded-Host (nginx), nunca del propio Origin.
        """
        origen = str(self.headers.get("Origin") or "").strip()
        if not origen:
            return True
        try:
            host_origen = urllib.parse.urlparse(origen).netloc.lower()
        except Exception:
            return False
        esperado = str(
            self.headers.get("X-Forwarded-Host") or self.headers.get("Host") or ""
        ).split(",")[0].strip().lower()
        return bool(host_origen) and host_origen == esperado

    def do_POST(self):
        ruta = self.path.split("?")[0]
        if not self._origen_ok():
            self._json({"ok": False, "error": "origen no permitido"}, 403)
            return
        if ruta == "/api/crear_acceso":
            self._api_crear_acceso()
            return
        if ruta == "/api/login":
            self._api_login()
            return
        if ruta == "/api/acceso/recuperar":
            self._api_acceso_recuperar()
            return
        if ruta == "/api/acceso/restablecer":
            self._api_acceso_restablecer()
            return
        if ruta == "/api/oidc/estado":
            self._api_oidc_estado()
            return
        if ruta == "/api/cuenta/metodos":
            self._api_cuenta_metodos()
            return
        if ruta == "/api/cuenta/desvincular":
            self._api_cuenta_desvincular()
            return
        if ruta == "/api/admin/oidc":
            # Acción solo si trae los datos del proveedor; si no, es lectura.
            if self._es_accion():
                self._api_admin_oidc_guardar()
            else:
                self._api_admin_oidc_ver()
            return
        if ruta == "/api/free/solicitar":
            self._api_free_solicitar()
            return
        if ruta == "/api/free/verificar":
            self._api_free_verificar()
            return
        if ruta == "/api/entrar_free":
            self._api_entrar_free()
            return
        if ruta == "/api/entrar_pro":
            self._api_entrar_pro()
            return
        if ruta == "/api/salir":
            self._api_salir()
            return
        if ruta == "/api/pro/solicitar":
            self._api_pro_solicitar()
            return
        if ruta == "/api/clave_pro/activar":
            self._api_clave_pro_activar()
            return
        if ruta == "/api/clave_pro/estado":
            self._api_clave_pro_estado()
            return
        if ruta == "/api/certificado":
            # Sin sesión a propósito: es lo que lee el sensor de Home
            # Assistant para la tarjeta del panel. Solo devuelve la fecha de
            # caducidad del certificado, que además es información pública
            # (está en el propio certificado que sirve).
            cert = estado_certificado(self.headers)
            self._json(
                {
                    "ok": True,
                    "caduca": cert["caduca"],
                    "dias": cert["dias"],
                    "vigente": cert["vigente"],
                    "dominios": cert["dominios"],
                    "aviso": cert["aviso"],
                    "ssl_montada": os.path.isfile("/ssl/fullchain.pem"),
                    "carpetas": carpetas_tls(),
                }
            )
            return
        # La configuración de la biblioteca también se acepta por POST aquí (la
        # misma función sirve para los dos verbos). El GET de esta ruta está
        # antes, en `do_GET`, que es donde se sirve el GET.
        if ruta == "/api/biblioteca/config":
            self._api_biblioteca_config()
            return
        # Baja y alta de los avisos por correo. VAN ANTES de la compuerta de
        # sesión a propósito: quien pincha el enlace del pie de un aviso tiene
        # correo, pero lo normal es que NO esté dentro de la app. Si cayeran
        # detrás de la compuerta, el enlace contestaría «sesión no válida» y
        # darse de baja sería imposible —justo lo contrario de lo que promete
        # el pie del correo—. La autorización aquí es el token, no la cookie.
        if ruta == "/baja-correo":
            # La página, por si llega por POST (algún cliente la manda así).
            self._html(_html_baja_correo(idioma=_idioma_navegador(self.headers)))
            return
        if ruta == "/api/baja-correo":
            # La acción: dar de baja o volver a dar de alta.
            self._api_baja_correo()
            return
        if not self._sesion_actual():
            self._json({"ok": False, "error": _msg("sin_sesion", self.headers)}, 401)
            return
        # Usuario con la prueba gratuita ya caducada: entra, pero no trabaja.
        # Se le deja consultar su rol y activar una clave Pro, que es la única
        # salida que tiene. El resto de funciones se le cierran.
        if self._bloqueado_por_prueba() and ruta not in LIBERADAS_SIN_PRO:
            self._json(
                {
                    "ok": False,
                    "error": config_leer().get("texto_prueba_caducada")
                    or "Tu prueba gratuita ha caducado. Introduce una "
                    "clave Pro para seguir usando SkateDS.",
                    "prueba_caducada": True,
                },
                402,
            )
            return
        rutas = {
            "/api/rol": self._api_rol,
            "/api/admin/novedades": self._api_admin_novedades_ver,
            "/api/cambiar_clave": self._api_cambiar_clave,
            "/api/ia": self._api_ia,
            "/api/compositor/ia/audio": self._api_compositor_ia_audio,
            "/api/proxy": self._api_proxy,
            "/api/proxy_lote": self._api_proxy_lote,
            "/api/biblioteca/leer": self._api_biblioteca_leer,
            "/api/biblioteca/audio": self._api_biblioteca_audio,
            "/api/importar-url": self._api_importar_url,
            "/api/identificar": self._api_identificar,
            "/api/sheet_instalar": self._api_sheet_instalar,
            "/api/descargar": self._api_descargar,
            "/api/admin/uso": self._api_admin_uso,
            "/api/admin/ia/fuentes": self._api_admin_ia_fuentes,
            "/api/admin/ia/comprobar": self._api_admin_ia_comprobar,
            "/api/admin/ia/groq/clave": self._api_admin_ia_groq_clave,
            "/api/admin/ia/tiempo": self._api_admin_ia_tiempo,
            "/api/admin/ia/tiempo/comprobar": self._api_admin_ia_tiempo_comprobar,
            "/api/admin/ia/control": self._api_admin_ia_control,
            "/api/admin/flm/estado": self._api_admin_flm_estado,
            "/api/admin/flm/proveedores": self._api_admin_flm_proveedores,
            "/api/admin/flm/claves": self._api_admin_flm_claves,
            "/api/admin/flm/modelos": self._api_admin_flm_modelos,
            "/api/admin/flm/prueba/estado": self._api_admin_flm_prueba_estado,
            "/api/admin/flm/prueba/iniciar": self._api_admin_flm_prueba_iniciar,
            "/api/admin/flm/credenciales": self._api_admin_flm_credenciales,
            "/api/admin/flm/clave": self._api_admin_flm_clave,
            "/api/admin/flm/clave/editar": self._api_admin_flm_clave_editar,
            "/api/admin/flm/clave/baja": self._api_admin_flm_clave_baja,
            "/api/admin/flm/modelo": self._api_admin_flm_modelo,
            "/api/admin/flm/modelo/editar": self._api_admin_flm_modelo_editar,
            "/api/admin/flm/modelo/probar": self._api_admin_flm_modelo_probar,
            "/api/admin/flm/modelo/baja": self._api_admin_flm_modelo_baja,
            "/api/admin/flm/asignar": self._api_admin_flm_asignar,
            "/api/admin/ia/usuarios": self._api_admin_ia_usuarios,
            "/api/admin/ia/usuario": self._api_admin_ia_usuario,
            "/api/admin/ia/historial": self._api_admin_ia_historial,
            "/api/admin/ia/alertas": self._api_admin_ia_alertas,
            "/api/admin/ffmpeg/prueba": self._api_admin_ffmpeg_prueba,
            "/api/admin/errores": self._api_admin_errores,
            "/api/admin/config": self._api_admin_config_ver,
            "/api/admin/pro": self._api_admin_pro_listar,
            "/api/admin/certificado": self._api_admin_certificado,
        }
        if ruta == "/api/admin/claves":
            metodo = (self.headers.get("X-Metodo") or "").upper()
            if metodo == "POST" and self._es_accion():
                self._api_admin_claves_crear()
            elif metodo == "PUT" and self._es_accion():
                self._api_admin_claves_enviar()
            elif metodo == "DELETE" and self._es_accion():
                self._api_admin_claves_revocar()
            else:
                # Sin datos en el cuerpo es la lectura del panel: NUNCA crear
                # una clave por abrir una pantalla.
                self._api_admin_claves_listar()
            return
        if ruta == "/api/admin/pro":
            metodo = (self.headers.get("X-Metodo") or "").upper()
            if metodo == "POST" and self._es_accion():
                self._api_admin_pro_confirmar()
            elif metodo == "DELETE" and self._es_accion():
                self._api_admin_pro_reenviar()
            else:
                self._api_admin_pro_listar()
            return
        if ruta == "/api/admin/drive":
            self._api_admin_drive()
            return
        if ruta == "/api/admin/backup":
            # El método puede venir en la cabecera `X-Metodo` (la usa el panel
            # para distinguir acciones de guardado) o, si no viene, en el
            # método HTTP real de la petición. Antes solo se miraba la
            # cabecera: una petición POST sin ella caía en la rama de «ver»,
            # que responde `{ok:true}` sin `resumen`, y el panel enseñaba
            # «✅ undefined» sin haber hecho la copia.
            metodo = (self.headers.get("X-Metodo") or "").upper()
            if not metodo:
                metodo = (self.command or "").upper()
            if metodo == "POST" and self._es_accion():
                self._api_admin_backup_accion()
            elif metodo == "PUT" and self._es_accion():
                self._api_admin_backup_config()
            else:
                self._api_admin_backup_ver()
            return
        if ruta == "/api/admin/fuentes":
            self._api_admin_fuentes()
            return
        if ruta == "/api/biblioteca/config":
            self._api_biblioteca_config()
            return
        if ruta == "/api/admin/normativa":
            self._api_admin_normativa()
            return
        if ruta == "/api/admin/normativa/registro":
            self._api_admin_normativa_registro()
            return
        if ruta == "/api/admin/config":
            # Acción solo si trae datos que guardar. La lectura del panel pasaba
            # por aquí con `X-Metodo: POST` y cuerpo vacío desde la v15.13.1, así
            # que ABRIR la sección de configuración SOBRESCRIBÍA config.json
            # entero (con la política migrada). Una acción se reconoce por lo que
            # trae: un cuerpo vacío es una lectura.
            if self._es_accion():
                self._api_admin_config_guardar()
            else:
                self._api_admin_config_ver()
            return
        if ruta == "/api/novedades/vista":
            # Registra una visualización: hace falta sesión (el contador es
            # por usuario y no puede tocarlo el cliente).
            if self._es_accion():
                self._api_novedades_vista()
            return
        if ruta == "/api/admin/novedades":
            # Igual que la configuración: una petición vacía es una LECTURA
            # (así la abre el panel) y con datos, un guardado.
            if self._es_accion():
                self._api_admin_novedades_guardar()
            else:
                self._api_admin_novedades_ver()
            return
        if ruta == "/api/admin/novedades/borrar":
            if self._es_accion():
                self._api_admin_novedades_borrar()
            return
        if ruta == "/api/admin/smtp":
            metodo = (self.headers.get("X-Metodo") or "").upper()
            if metodo == "POST" and self._es_accion():
                self._api_admin_smtp_guardar()
            elif metodo == "PUT" and self._es_accion():
                self._api_admin_smtp_test()
            else:
                self._api_admin_smtp_ver()
            return
        if ruta == "/api/admin/correo-plantillas":
            self._api_admin_correo_plantillas()
            return
        if ruta == "/api/admin/correo-previa":
            if not self._es_accion():
                self._json(
                    {"ok": False, "error": _msg("clave_metodo", self.headers)}, 405
                )
                return
            self._api_admin_correo_previa()
            return
        if ruta == "/api/admin/correo-masivo":
            if not self._es_accion():
                self._json(
                    {"ok": False, "error": _msg("clave_metodo", self.headers)}, 405
                )
                return
            self._api_admin_correo_masivo()
            return
        if ruta == "/api/admin/usuarios":
            metodo = (self.headers.get("X-Metodo") or "").upper()
            if metodo == "POST" and self._es_accion():
                self._api_admin_usuarios_crear()
            elif metodo == "PUT" and self._es_accion():
                self._api_admin_usuarios_actualizar()
            elif metodo == "DELETE" and self._es_accion():
                self._api_admin_usuarios_borrar()
            else:
                self._api_admin_usuarios_listar()
            return
        if ruta == "/api/admin/reglamentos":
            metodo = (self.headers.get("X-Metodo") or "").upper()
            if metodo == "POST" and self._es_accion():
                self._api_admin_reglamentos_guardar()
            else:
                self._api_admin_reglamentos_ver()
            return
        if ruta == "/api/admin/capa":
            metodo = (self.headers.get("X-Metodo") or "").upper()
            if metodo == "POST" and self._es_accion():
                self._api_admin_capa_guardar()
            else:
                self._api_admin_capa_ver()
            return
        if ruta == "/api/admin/temporadas":
            self._api_admin_temporadas()
            return
        if ruta == "/api/proyectos":
            self._api_proyectos()
            return
        if ruta == "/api/audio":
            # La sesión se pide aquí: `do_POST` solo comprueba que EXISTA una
            # (arriba, con el 401), no la guarda en una variable. Sin esto,
            # SAVE/LIST/DELETE de audio fallaban con NameError y la subida de
            # audio se caía en la app real, no en las pruebas.
            ses = self._sesion_actual()
            quien = (ses or {}).get("usuario") or "anónimo"
            metodo = (self.headers.get("X-Metodo") or "LIST").upper()
            # LIST es la lectura. SAVE y DELETE son acciones.
            #
            # SAVE **no** se mira con `_es_accion()`: su cuerpo es el audio
            # binario, que no es JSON, así que la regla general no puede
            # reconocerlo. Si no trae audio, ya se lo dice
            # `_api_audio_guardar` con un 400 claro, en lugar de dejar la
            # subida en silencio.
            if metodo == "DELETE" and not self._es_accion():
                metodo = "LIST"
            if metodo == "SAVE":
                self._api_audio_guardar(quien)
            elif metodo == "DELETE":
                self._api_audio_borrar(quien)
            else:
                self._api_audio_listar(quien)
            return
        if ruta == "/api/computo/analisis":
            self._api_computo_analisis()
            return
        if ruta == "/api/proyecto/subir":
            self._api_proyecto_subir()
            return
        if ruta == "/api/admin/proyectos":
            self._api_admin_proyectos()
            return
        accion = rutas.get(ruta)
        if accion is None:
            self._json(
                {
                    "ok": False,
                    "error": _msg("clave_ruta", self.headers),
                },
                404,
            )
        else:
            accion()

    def list_directory(self, path):
        """Sin listado de directorios: solo se sirven ficheros de la app."""
        self.send_error(404, "No encontrado")
        return None

    # ---------- Copias de seguridad ----------
    def _api_admin_backup_ver(self):
        if not self._requiere_admin():
            self._json({"ok": False, "error": _msg("solo_admin", self.headers)}, 403)
            return
        import backup

        self._json({"ok": True, "backup": backup.estado()})

    def _api_admin_backup_config(self):
        if not self._requiere_admin():
            self._json({"ok": False, "error": _msg("solo_admin", self.headers)}, 403)
            return
        import backup

        try:
            datos = self._cuerpo()
        except Exception as e:
            self._json({"ok": False, "error": str(e)}, 400)
            return
        parcial = config_leer()
        actual = dict(parcial.get("backup") or {})
        for k in ("activo", "destino", "cadencia_horas", "retener", "cifrar"):
            if k in datos:
                actual[k] = datos[k]
        if "retener" in actual:
            try:
                actual["retener"] = max(1, min(30, int(actual["retener"])))
            except (TypeError, ValueError):
                pass
        if "cadencia_horas" in actual:
            try:
                actual["cadencia_horas"] = max(
                    1, min(8760, int(actual["cadencia_horas"]))
                )
            except (TypeError, ValueError):
                pass
        actual["activo"] = bool(actual.get("activo"))
        actual["cifrar"] = actual.get("cifrar", True) is not False
        parcial["backup"] = actual
        config_guardar({"backup": actual})

        if datos.get("clave"):
            ok, detalle = backup.poner_clave(str(datos["clave"]))
            if not ok:
                self._json({"ok": False, "error": detalle}, 400)
                return
        backup.log_añadir(
            "Configuración",
            "ok",
            "destino=%s retención=%s activa=%s"
            % (
                actual.get("destino") or "-",
                actual.get("retener"),
                actual.get("activo"),
            ),
        )
        self._json({"ok": True, "backup": backup.estado()})

    # ---------------- Google Drive (copias): autorización de la cuenta ----
    def _api_admin_drive(self):
        """Acciones del flujo OAuth con Google Drive.

        Todo requiere administrador. Ninguna respuesta incluye secretos: del
        token solo se dice si existe y cuándo caduca el acceso."""
        if not self._requiere_admin():
            self._json({"ok": False, "error": _msg("solo_admin", self.headers)}, 403)
            return
        try:
            p = self._cuerpo()
        except Exception:
            p = {}
        accion = str((p or {}).get("accion") or "estado")

        if accion == "estado":
            self._json({"ok": True, "drive": drive_estado()})
            return

        if accion == "cliente":
            cid = str(p.get("client_id") or "").strip()
            sec = str(p.get("client_secret") or "").strip()
            if not cid or not sec:
                self._json({"ok": False, "error": _msg("ad_oauth", self.headers)}, 400)
                return
            drive_guardar_cliente(cid, sec)
            # Si cambia el cliente, la autorización anterior deja de servir:
            # se avisa en vez de dejar algo que parece conectado y no lo está.
            self._json({"ok": True, "drive": drive_estado()})
            return

        if accion == "cliente_quitar":
            # Cambiar de credencial invalida la autorización anterior: se
            # borran las tres cosas para no dejar algo que parece conectado y
            # no lo está.
            for ruta in (
                ARCHIVO_DRIVE_CLIENTE,
                ARCHIVO_DRIVE_TOKEN,
                ARCHIVO_DRIVE_PEND,
            ):
                try:
                    os.remove(ruta)
                except OSError:
                    pass
            conf = configparser.ConfigParser()
            if os.path.isfile(ARCHIVO_RCLONE_CONF):
                try:
                    with open(ARCHIVO_RCLONE_CONF, "r", encoding="utf-8") as f:
                        conf.read_file(f)
                except Exception:
                    conf = configparser.ConfigParser()
            if conf.has_section(DRIVE_REMOTO):
                conf.remove_section(DRIVE_REMOTO)
                tmp = ARCHIVO_RCLONE_CONF + ".tmp"
                with open(tmp, "w", encoding="utf-8") as f:
                    conf.write(f)
                try:
                    os.chmod(tmp, 0o600)
                except OSError:
                    pass
                os.replace(tmp, ARCHIVO_RCLONE_CONF)
            self._json({"ok": True, "drive": drive_estado()})
            return

        if accion == "iniciar":
            ses = self._sesion_actual() or {}
            r = drive_iniciar(
                self.headers,
                sesion={
                    "usuario_id": ses.get("usuario_id"),
                    "sesion_token": self._token_sesion(),
                },
            )
            if not r.get("ok"):
                self._json({"ok": False, "error": r.get("error")}, 400)
            else:
                self._json({"ok": True, "url": r["url"]})
            return

        if accion == "comprobar":
            self._json(drive_comprobar(cabeceras=self.headers))
            return

        if accion == "renovar":
            tok, err = drive_refrescar()
            if not tok:
                self._json({"ok": False, "error": err}, 400)
            else:
                err = drive_escribir_conf()
                self._json({"ok": not err, "error": err, "drive": drive_estado()})
            return

        if accion == "revocar":
            self._json(drive_revocar())
            return

        self._json({"ok": False, "error": _msg("ad_accion", self.headers)}, 400)

    def _api_admin_drive_callback(self):
        """Vuelta de Google OAuth (la abre el navegador del administrador).

        No hace falta sesión para RECIBIRLA: quien vuelve es Google con el
        código, y la garantía no es la sesión sino el `state` que generamos y
        guardamos al empezar. Lo que sí se comprueba es que el administrador
        siga siendo quien empezó la autorización (mismo pendiente en datos/).
        Devuelve una página HTML sencilla: no hay nada que pintar en la app
        desde una pestaña que se abre sola."""
        q = urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
        code = (q.get("code") or [""])[0]
        state = (q.get("state") or [""])[0]
        err_google = (q.get("error") or [""])[0]
        if err_google:
            self._html_drive(
                "Google no ha autorizado el acceso",
                "Motivo: %s. Puedes volver a intentarlo desde "
                "Administración → Copias." % err_google[:80],
            )
            return
        # La sesión con la que vuelve el navegador: es la que tiene que
        # coincidir con la que empezó, para que otra sesión no se quede con la
        # conexión de Google Drive.
        ses = self._sesion_actual() or {}
        r = drive_callback(
            code,
            state,
            self.headers,
            sesion={
                "usuario_id": ses.get("usuario_id"),
                "sesion_token": self._token_sesion(),
            },
        )
        if not r.get("ok"):
            self._html_drive(
                "No se ha podido conectar con Google Drive",
                r.get("error") or "error desconocido",
            )
            return
        self._html_drive(
            "Google Drive conectado",
            "La autorización se ha guardado en el servidor. Ya "
            "puedes cerrar esta ventana y comprobar la conexión "
            "en Administración → Copias.",
        )

    def _html_drive(self, titulo, mensaje):
        """Página mínima de respuesta del callback (sin depender de la app)."""
        import html as _html

        cuerpo = (
            '<!doctype html><html lang="es"><head><meta charset="utf-8">'
            '<meta name="viewport" content="width=device-width,'
            'initial-scale=1"><title>%s</title></head>'
            '<body style="font-family:sans-serif;max-width:34em;margin:'
            '12%% auto;padding:0 1em;line-height:1.5"><h1>%s</h1>'
            "<p>%s</p></body></html>"
            % (_html.escape(titulo), _html.escape(titulo), _html.escape(mensaje))
        )
        self._html(cuerpo)

    def _api_admin_backup_accion(self):
        if not self._requiere_admin():
            self._json({"ok": False, "error": _msg("solo_admin", self.headers)}, 403)
            return
        import backup

        try:
            datos = self._cuerpo()
        except Exception:
            datos = {}
        accion = (datos or {}).get("accion", "probar")
        if accion == "probar":
            # Comprobación rápida: ¿está rclone y hay destino? Se usa el
            # buscador de backup.py, que también encuentra el binario que viaja
            # con la app (skateds/bin/rclone); con shutil.which el panel decía
            # «rclone no está instalado» en OuiHeberg, donde no hay rclone en el
            # PATH pero sí junto al código.
            import shutil

            hay = backup._rclone_bin() or shutil.which("rclone")
            if not hay:
                backup.log_añadir(
                    "Prueba", "error", "rclone no está instalado en este equipo"
                )
            self._json({"ok": True, "backup": backup.estado()})
            return
        if accion == "ahora":
            ok, resumen, error = backup.ejecutar()
            self._json(
                {
                    "ok": ok,
                    "resumen": resumen,
                    "error": error,
                    "backup": backup.estado(),
                }
            )
            return
        self._json({"ok": False, "error": _msg("ad_accion", self.headers)}, 400)

    def translate_path(self, path):
        """Nunca salir de la carpeta del proyecto."""
        ruta = super().translate_path(path)
        # Se compara con la ruta REAL de BASE, no con la escrita: en macOS
        # /tmp es un enlace a /private/tmp, y servidor desde un temporal
        # (pruebas automáticas, despliegues de ensayo) hacía que TODO lo
        # estático devolviera 404 sin más explicación.
        real = os.path.realpath(ruta)
        base_real = os.path.realpath(BASE)
        if real != base_real and not real.startswith(base_real + os.sep):
            return os.path.join(BASE, "__no_existe__")
        return ruta

    def end_headers(self):
        # Estáticos con ?v=<versión>: la URL cambia con cada versión, así
        # que se pueden cachear un año (auditoría 2026-12-21: todo salía
        # no-store y el navegador redescargaba ~6,7 MB de JS/CSS en cada
        # entrada). El resto (HTML, API, datos) sigue no-store.
        if getattr(self, "_cache_larga", False):
            self.send_header(
                "Cache-Control", "public, max-age=31536000, immutable"
            )
        else:
            self.send_header("Cache-Control", "no-store")
        # Cabeceras de seguridad. Se añaden aquí, en un solo sitio, para que
        # valgan igual para la página, las APIs, los ficheros estáticos y el
        # HTML de acceso, sin tener que acordarse en cada respuesta.
        #
        # - `nosniff`: sin esto el navegador puede interpretar un .json o un
        #   .txt de la carpeta de datos como si fuera código.
        # - `frame-ancestors 'none'` / `X-Frame-Options: DENY`: esta app tiene
        #   panel de administración y descarga de datos. Que otra página la
        #   enclose en un iframe es la vía clásica para hacer clic donde el
        #   usuario no quiere (clickjacking).
        # - `object-src 'none'` y `base-uri 'none'`: la app no usa <object> ni
        #   <base>, así que se prohíben sin coste.
        #
        # Lo que NO se añade, y por qué: `script-src`/`style-src` cerrados.
        # La página usa estilos en línea y el CSP rompería el aspecto sin
        # aportar nada que `frame-ancestors` no cubra ya. HSTS tampoco: la app
        # sirve en HTTP cuando no hay certificado, y Headers estáticos de HSTS
        # en un puerto que también habla HTTP rompen el acceso.
        self.send_header("X-Content-Type-Options", "nosniff")
        self.send_header("Referrer-Policy", "strict-origin-when-cross-origin")
        self.send_header("X-Frame-Options", "DENY")
        self.send_header(
            "Content-Security-Policy",
            "frame-ancestors 'none'; object-src 'none'; base-uri 'none'",
        )
        self.send_header(
            "Permissions-Policy", "camera=(), geolocation=(), payment=()"
        )
        if self._es_https():
            # Solo con HTTPS de verdad (directo o tras el proxy de nginx,
            # que lo dice en X-Forwarded-Proto). Ponerlo en HTTP no protege
            # nada y además el navegador guarda la regla para siempre.
            self.send_header("Strict-Transport-Security", "max-age=31536000")
        super().end_headers()


# ---------------- hilo que vigila el certificado ----------------
RUTA_RENOVAR = os.path.join(DATOS, "renovar-cert.sh")
_ESTADO_CERT = {"ultima": 0.0, "resultado": "", "renovaciones": 0}


def _renovar_certificado():
    """Ejecuta renovar-cert.sh si está. Devuelve (ok, mensaje)."""
    if not os.path.isfile(RUTA_RENOVAR):
        return False, "no está el script de renovación"
    try:
        import subprocess

        p = subprocess.run(["sh", RUTA_RENOVAR], capture_output=True, timeout=60)
        if p.returncode == 0:
            _ESTADO_CERT["renovaciones"] += 1
            return True, "correcto"
        return False, "el script terminó con error %d" % p.returncode
    except Exception as e:
        return False, str(e)


def hilo_certificado():
    """Cada 12 horas llama al script y guarda el estado para el panel."""
    while True:
        try:
            ok, detalle = _renovar_certificado()
            _ESTADO_CERT["resultado"] = "ok" if ok else "fallo: " + detalle
            _ESTADO_CERT["ultima"] = time.time()
            if ok:
                print("Certificado: revisado (script de renovación ejecutado).")
        except Exception as e:
            print("Certificado: no se pudo revisar (%s)" % e)
        # La primera pasada espera un poco para no competir con el arranque.
        for _ in range(12 * 60 * 60 // 10):
            time.sleep(10)


def _segunda_pasada_diagnostico(escribir, espera=60):
    """Reescribe el diagnóstico cuando el router ya está en pie."""
    time.sleep(espera)
    try:
        escribir()
    except Exception:
        pass


def _log_servidor(mensaje):
    """Deja constancia de TODO lo del servidor HTTP en datos/servidor.log.

    Sin shell en el alojamiento, este registro es la única forma de saber
    después qué pasó: en qué puerto se abrió, si hubo que reintentar y con
    qué error. Se escribe con hora y PID.
    """
    try:
        with open(_d("servidor.log"), "a", encoding="utf-8") as f:
            f.write(
                "%s pid=%d %s\n"
                % (time.strftime("%Y-%m-%d %H:%M:%S"), os.getpid(), mensaje)
            )
    except Exception:
        pass


def _abrir_servidor(puerto):
    """Abre el servidor HTTP en `puerto`, reintentando si está ocupado.

    Por qué se reintenta: si el proceso muere, el panel de OuiHeberg levanta
    un servidor de ESTÁTICOS en el mismo puerto para no dejar el sitio en
    blanco. Al rearrancar, ese estático puede seguir unos instantes con el
    puerto tomado. Reintentar —y dejar constancia de cada intento— es lo que
    Distingue un arranque limpio de un servicio que se queda sin API
    (la app respondería solo a los ficheros y los POST darían 501).
    """
    intento = 0
    while True:
        intento += 1
        try:
            srv = ServidorSkateDS(("0.0.0.0", puerto), Manejador)
            _log_servidor("bind OK puerto=%d (intento %d)" % (puerto, intento))
            return srv
        except OSError as e:
            _log_servidor(
                "bind FALLA puerto=%d intento=%d error=%s" % (puerto, intento, e)
            )
            if intento >= 900:  # ~30 min de reintentos
                _log_servidor("bind ABANDONADO tras %d intentos" % intento)
                raise
            time.sleep(2)


PUERTO_PANEL = 8206  # asignación de red del servidor #75383 en OuiHeberg


class ServidorSkateDS(ThreadingHTTPServer):
    """ThreadingHTTPServer con manejo honesto de los errores de CLIENTE.

    El `handle_error` de fábrica vuelca a la consola la traza completa de
    CUALQUIER excepción de un hilo. Internet escanea este puerto todo el día:
    clientes que cuelgan a mitad de respuesta (`BrokenPipeError`,
    `ConnectionResetError`), tiempos agotados y peticiones que ni siquiera son
    HTTP válido (`Bad HTTP/0.9 request type` lo imprime el propio
    `BaseHTTPRequestHandler` cuando la línea de petición no parsea). Nada de
    eso es un fallo del servicio: con la traza completa parecía que sí, y
    enterraba los errores reales entre cientos de líneas de ruido.

    Regla: si el cliente se fue o nunca habló HTTP, UNA línea en el registro
    («cliente cortó la conexión»), sin traza. Para cualquier otra excepción se
    conserva el comportamiento de fábrica (traza completa): los errores de
    programa siguen viéndose enteros.
    """

    def handle_error(self, request, client_address):
        tipo, valor = sys.exc_info()[:2]
        if tipo is not None and issubclass(
            tipo,
            (
                BrokenPipeError,
                ConnectionResetError,
                ConnectionAbortedError,
                socket.timeout,
                TimeoutError,
            ),
        ):
            _log_servidor(
                "cliente %s cortó la conexión (%s)" % (client_address, tipo.__name__)
            )
            return
        if tipo is not None and issubclass(tipo, OSError):
            _log_servidor(
                "cliente %s: error de red (%s: %s)"
                % (client_address, tipo.__name__, valor)
            )
            return
        return super().handle_error(request, client_address)


def _servir_tambien_en_puerto_panel(puerto_http):
    """Además del puerto configurado, escucha en el que espera el panel.

    Si el proceso cayó, el panel levanta un servidor de estáticos en el puerto
    de la asignación (8206) y la web deja de tener API (POST → 501). Este hilo
    intenta tomar ese puerto en cuanto queda libre, con reintentos, y lo deja
    anotado: así el proxy vuelve a hablar con el servidor de verdad.

    Con la configuración real de OuiHeberg el puerto asignado ES 8206 (el
    contenedor no define `MDS_PUERTO` ni `PORT`), así que este hilo no llega a
    hacer nada: el servidor principal ya escucha ahí. Queda como red de
    seguridad por si algún día el panel asigna otro puerto.
    """
    if puerto_http == PUERTO_PANEL:
        return
    while True:
        try:
            srv = _abrir_servidor(PUERTO_PANEL)
            _log_servidor(
                "puerto del panel %d tomado: la web vuelve a tener API" % PUERTO_PANEL
            )
            srv.serve_forever()
            return
        except Exception as e:
            _log_servidor("puerto del panel %d: %s" % (PUERTO_PANEL, e))
        time.sleep(5)


def main():
    # Al arrancar se cierran los permisos de los datos: un fichero que se quedó
    # en 0644 (versión anterior, herramienta externa) se arregla solo en vez de
    # seguir legible para cualquiera que se siente en la máquina.
    _cerrar_permisos_datos()
    # Guardián de estructura: si un bloque de código queda FUERA de la clase
    # Manejador, el fichero sigue compilando pero la app deja de responder a la
    # API (el GET serviría estáticos y el POST devolvería 501). Pasó en la
    # v15.15.1 al añadir una ruta: se comprobaba con herramientas/verificar.py
    # y no se ejecutó. Aquí se vigila en cada arranque.
    for _met in ("do_GET", "do_POST", "end_headers"):
        if _met not in Manejador.__dict__:
            _log_servidor("ESTRUCTURA ROTA: falta %s en la clase Manejador" % _met)
            print("ESTRUCTURA ROTA: falta %s en la clase Manejador" % _met)

    puerto = 8642
    if len(sys.argv) > 1:
        try:
            puerto = int(sys.argv[1])
        except ValueError:
            print("Puerto no válido: %r" % sys.argv[1])
            sys.exit(1)
    _log_servidor(
        "arrancando: puerto pedido=%d base=%s version=%s "
        "MDS_PUERTO=%r PORT=%r argv=%r"
        % (
            puerto,
            BASE,
            _version_actual(),
            os.environ.get("MDS_PUERTO"),
            os.environ.get("PORT"),
            sys.argv,
        )
    )
    # 0.0.0.0 (y no 127.0.0.1) porque dentro de un contenedor el bucle local
    # solo existe allí dentro: Home Assistant no podría redirigir su puerto.
    servidor = _abrir_servidor(puerto)
    _log_servidor("sirviendo en 0.0.0.0:%d" % puerto)
    # El puerto del panel (8206) se intenta también en un hilo: si el proceso
    # cayó, el panel lo ocupa con un servidor de estáticos y hay que
    # recuperarlo para que la web vuelva a tener API. El puerto se pasa como
    # ARGUMENTO (no como global): un NameError aquí dejaba el hilo muerto en
    # cada arranque sin que el servidor principal se enterase.
    try:
        threading.Thread(
            target=_servir_tambien_en_puerto_panel, args=(puerto,), daemon=True
        ).start()
        _log_servidor(
            "hilo del puerto del panel arrancado (puerto propio %d, "
            "puerto del panel %d)" % (puerto, PUERTO_PANEL)
        )
    except Exception as e:
        _log_servidor("no se pudo arrancar el hilo del puerto del panel: %s" % e)
    print("SkateDS sirviendo %s" % BASE)
    # IA: los límites se cuentan desde el registro del último día (un reinicio
    # no debe regalar cuota) y el registro se poda a los días de retención.
    try:
        ia_limite_sembrar()
        _fuera = uso_rotar(int(config_leer().get("ia_retencion_dias", 90) or 90))
        if _fuera:
            print("Registro de IA: %d líneas antiguas rotadas." % _fuera)
    except Exception:
        pass
    # IA: se dice en el arranque si está activa y con qué proveedor global, y
    # si hay FFmpeg, para que «la IA no responde» no dependa de acordarse de
    # mirar el panel.
    try:
        _cfg = config_leer()
        print(
            "IA: %s · proveedor global: %s · FFmpeg: %s"
            % (
                "ACTIVA" if _cfg.get("ia_global_activa", True) else "DESACTIVADA",
                _cfg.get("ia_proveedor_defecto") or "auto",
                "disponible" if Manejador._ruta_ffmpeg() else "NO disponible",
            )
        )
    except Exception:
        pass
    if leer_acceso():
        print("Acceso: admin creado. La app ofrece admin / prueba gratis / clave Pro.")
    else:
        print("PRIMER ARRANQUE: abre la app y crea tu usuario/contraseña.")

    # Motor de importación (yt-dlp): se dice en el arranque si está y dónde.
    # No se importa aquí —no queremos gastar RAM en una Raspberry que igual ni
    # usa el importador—, pero se dice la situación, porque «no funciona el
    # importador» y no saber por qué es lo que más cuesta diagnosticar.
    # Se lee con:  ha apps logs local_mds | grep -i motor
    try:
        if os.path.isdir(CARPETA_MOTOR):
            _n_motor = sum(len(_fich) for _r2, _d2, _fich in os.walk(CARPETA_MOTOR))
            print(
                "Motor de importación: motor/ presente en %s (%d ficheros)."
                % (CARPETA_MOTOR, _n_motor)
            )
        else:
            print(
                "Motor de importación: no hay motor/. El importador de URL "
                "responderá SIN_YTDLP hasta que se copie (ver "
                "docs/IMPORTADOR-URL-ARQUITECTURA.md apartado 14)."
            )
    except Exception:
        pass

    # Copias de seguridad: hilo en segundo plano que comprueba cada 15 min
    # si toca copia. Solo actúa si el administrador lo ha activado.
    try:
        import backup

        backup.arrancar()
        if (config_leer().get("backup") or {}).get("activo"):
            destino = (config_leer().get("backup") or {}).get("destino")
            print("Copias de seguridad activas -> %s" % (destino or "sin destino"))
        else:
            print("Copias de seguridad: apagadas (se activan en Admin).")
    except Exception as e:
        print("Copias de seguridad: no se pudieron arrancar (%s)" % e)

    # Certificado: se comprueba dos veces al día. Como Home Assistant no deja
    # montar la carpeta /ssl en la app, el script renovar-cert.sh copia el
    # certificado de DuckDNS cuando este disponible; si no, se avisa en el
    # panel Admin para que no se pase sin querer.
    threading.Thread(target=hilo_certificado, daemon=True).start()

    # Recopilación de normativa: hilo de fondo. No toca la web en ningún
    # momento; sólo escribe el registro y el estado en la carpeta de datos.
    try:
        threading.Thread(target=hilo_normativa_periodico, daemon=True).start()
    except Exception:
        pass

    # Router FreeLLMAPI local (v15.15.1): se lanza AQUÍ y un hilo lo vigila.
    # No hay systemd en el contenedor: este es el mecanismo real de arranque.
    # OJO: en un HILO, nunca en el hilo principal — lanzar el router tarda
    # decenas de segundos y el servidor HTTP tiene que estar escuchando ya
    # (v15.15.2: el arranque bloqueaba y el proceso caía; el hueco de OuiHeberg
    # servía entonces los estáticos y la app devolvía 404/501).
    try:
        import flm_arranque

        def _arrancar_router():
            try:
                print("FreeLLMAPI: %s" % flm_arranque.asegurar(log=print))
            except Exception as e:
                print("FreeLLMAPI: no se pudo arrancar (%s)" % e)

        threading.Thread(target=_arrancar_router, daemon=True).start()
        threading.Thread(
            target=flm_arranque.vigilar, kwargs={"log": print}, daemon=True
        ).start()
    except Exception as e:
        print("FreeLLMAPI: no se pudo arrancar el vigilante (%s)" % e)

    # Diagnóstico del entorno y latido: en hilos también. El diagnóstico se
    # escribe en datos/ (solo administración) para poder comprobar versiones y
    # binarios sin depender de una shell; el latido permite ver por SFTP que el
    # proceso sigue vivo (si deja de escribirse, el proceso cayó).
    def _escribir_diagnostico():
        try:
            with open(_d("diagnostico_arranque.json"), "w", encoding="utf-8") as f:
                json.dump(diagnostico_entorno(), f, ensure_ascii=False, indent=1)
            try:
                os.chmod(_d("diagnostico_arranque.json"), 0o600)
            except OSError:
                pass
        except Exception as e:
            print("Diagnóstico del entorno no se pudo escribir (%s)" % e)

    def _latido():
        while True:
            try:
                with open(_d("latido.json"), "w", encoding="utf-8") as f:
                    json.dump(
                        {
                            "ts": time.strftime("%Y-%m-%d %H:%M:%S"),
                            "version": _version_actual(),
                            "pid": os.getpid(),
                            "puerto": puerto,
                            "escuchando": True,
                        },
                        f,
                    )
            except Exception:
                pass
            time.sleep(60)

    threading.Thread(target=_escribir_diagnostico, daemon=True).start()
    threading.Thread(
        target=_segunda_pasada_diagnostico, args=(_escribir_diagnostico,), daemon=True
    ).start()
    threading.Thread(target=_latido, daemon=True).start()

    # Sonda ÚNICA de OpenCode, 3 minutos después del arranque: lanzar su
    # cliente cuesta memoria (binario de 200 MB), así que se hace UNA vez y
    # queda escrito el motivo real si falla. No se repite: el descubrimiento
    # normal sigue siendo a demanda del administrador.
    def _sonda_opencode():
        time.sleep(180)
        try:
            with open(_d("diagnostico_opencode.json"), "w", encoding="utf-8") as f:
                json.dump(
                    diagnostico_opencode_detalle(), f, ensure_ascii=False, indent=1
                )
            try:
                os.chmod(_d("diagnostico_opencode.json"), 0o600)
            except OSError:
                pass
        except Exception:
            pass

    threading.Thread(target=_sonda_opencode, daemon=True).start()
    print("Diagnóstico del entorno en datos/ · latido en datos/latido.json")

    # HTTPS si hay certificado; si no, HTTP (todo funciona igual).
    esquema = "http"
    servidor.con_tls = False
    try:
        ctx, ruta = cargar_tls()
        if ctx:
            servidor.socket = ctx.wrap_socket(servidor.socket, server_side=True)
            esquema = "https"
            servidor.con_tls = True
            print("HTTPS: activado. Certificado: %s" % ruta)
        else:
            print("HTTPS: sin certificado, la app sirve en HTTP.")
    except Exception as e:
        print("HTTPS: no se pudo activar (%s); se sirve en HTTP." % e)

    # Nombre e IP del contenedor: es lo que usan los proxies de Home Assistant
    # (NGINX, etc.) para poder llegar hasta la app desde fuera.
    try:
        import socket

        print(
            "Contenedor: %s — IP: %s"
            % (socket.gethostname(), socket.gethostbyname(socket.gethostname()))
        )
    except Exception:
        pass

    print("Abre: %s://localhost:%d/   (Ctrl+C para detener)" % (esquema, puerto))
    # Si serve_forever cayera, el proceso moriría y el alojamiento serviría
    # los estáticos: la app dejaría de responder a la API (404/501). Se
    # reintenta siempre, con el fallo anotado, para que eso no pase.
    while True:
        try:
            servidor.serve_forever()
        except KeyboardInterrupt:
            print("\nServidor detenido.")
            servidor.server_close()
            return
        except Exception as e:
            print("serve_forever: %s (se reintenta en 2 s)" % e)
            try:
                with open(_d("servidor_errores.log"), "a", encoding="utf-8") as f:
                    f.write(
                        "%s serve_forever: %s\n"
                        % (time.strftime("%Y-%m-%d %H:%M:%S"), e)
                    )
            except Exception:
                pass
            time.sleep(2)


_cargar_sesiones()  # las sesiones de ayer siguen valiendo
_temporales_limpiar()  # y los temporales de una importación cortada, fuera


if __name__ == "__main__":
    main()
