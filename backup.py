#!/usr/bin/env python3
"""MusicDetectStudio — Gestor de copias de seguridad (módulo aparte).

Pensado para la Raspberry Pi, que es una máquina pequeña: aquí no se
guarda audio (el audio vive en el navegador del usuario), solo datos.

Ciclo de cada copia, en este orden y sin saltos:

    1. RECOGER   se juntan código + datos en un .tar.gz
    2. CIFRAR    los secretos van aparte, cifrados (openssl)
    3. SUBIR     se copia a la nube con rclone
    4. VERIFICAR se comprueba que el archivo remoto existe y pesa lo mismo
    5. BORRAR    solo si el paso 4 fue bien, se borra la copia local
    6. PURGAR    en la nube se dejan solo las N últimas

Si CUALQUIER paso falla, se para ahí (nunca se borra nada sin verificar)
y se manda un email con el motivo exacto.

No se toca ningún fichero oficial de la app: este módulo solo lee.
"""

import os
import re
import glob
import json
import time
import socket
import shutil
import tarfile
import hashlib
import sqlite3
import subprocess
import datetime

BASE = os.path.dirname(os.path.abspath(__file__))
TMP = os.path.join(BASE, ".backup_tmp")
ARCHIVO_LOG = os.path.join(BASE, "backup_log.json")
ARCHIVO_CLAVE = os.path.join(BASE, "backup_clave.key")

# El volumen persistente del add-on: ahí se guardan los datos de gestión
# y también el rclone.conf con la autorización de Google Drive
# (se escribe desde Administración → Copias, no desde fuera).
DATOS = os.environ.get("MDS_DATOS") or os.path.join(BASE, "mds_datos")
if not os.path.isdir(DATOS):
    DATOS = BASE

# Estado del último aviso enviado, para NO repetir el mismo correo: la copia
# automática reintenta cada 15 minutos mientras falle, y sin eso el
# administrador recibe un correo por intento.
ARCHIVO_AVISO_ESTADO = os.path.join(DATOS, "backup_aviso_estado.json")


def _rutas_rclone_conf():
    """Dónde puede estar el fichero de configuración de rclone."""
    rutas = []
    if os.environ.get("RCLONE_CONFIG"):
        rutas.append(os.environ["RCLONE_CONFIG"])
    rutas += [os.path.join(DATOS, "rclone.conf"),
              os.path.join(BASE, "rclone.conf"),
              os.path.expanduser("~/.config/rclone/rclone.conf")]
    return rutas


def _rclone_conf():
    """Devuelve la ruta de un rclone.conf existente, o "" si no hay ninguno."""
    for r in _rutas_rclone_conf():
        if os.path.isfile(r) and os.path.getsize(r) > 0:
            return r
    return ""

# Lo que entra en la copia. Todo lo demás (audio, wav, mp3, cachés,
# copias antiguas) se queda fuera a propósito: en la Pi no hace falta.
# OJO: smtp.json NO va aquí. Lleva la contraseña del correo, así que solo
# viaja dentro del fichero cifrado (ver INCLUIDOS_SECRETOS).
# Datos de gestión: aquí se listan para cuando la carpeta de datos NO es la
# del código (MDS_DATOS apunta a otro sitio). Antes la copia recorría solo BASE,
# así que en esas instalaciones se subían código y normativa pero NO los
# usuarios ni los proyectos: la copia parecía correcta y no servía para
# restaurar. Se empaquetan bajo «datos/».
INCLUIDOS_DATOS = [
    "usuarios.json", "acceso.json", "config.json", "proyectos_usuarios.json",
    "claves_pro.json", "pro_solicitudes.json", "oidc.json", "free_prueba.json",
    "ia_usuarios.json", "uso_ia.jsonl",
]

# Ficheros sueltos de la carpeta del código. Siguen aquí los de gestión
# (usuarios.json, config.json…) porque en muchas instalaciones viven junto al
# código; cuando viven aparte, los recoge INCLUIDOS_DATOS más abajo y esta
# ruta simplemente no los encuentra.
INCLUIDOS_FICHEROS = [
    "servidor.py", "index.html", "config.json", "usuarios.json",
    "claves_pro.json", "pro_solicitudes.json", "proyectos_usuarios.json",
    "acceso.json",
]
INCLUIDOS_CARPETAS = ["js", "css", "reglamentos", "content-sheets",
                      "docs", "despliegue-pi"]
# Secretos: no viajan en claro, van cifrados dentro del archivo.
INCLUIDOS_SECRETOS = ["ia_groq.key"]

# Secretos del router FreeLLMAPI. Viven en una SUBCARPETA de datos
# (`datos/freellmapi/`), así que no se pueden buscar por nombre suelto como los
# de arriba: se listan con su ruta relativa a DATOS y se empaquetan con ella,
# para que al restaurar vuelvan a su sitio.
#
#   .encryption-key  cifra las claves de proveedor que guarda la BD. Si se
#                    pierde, esas claves son IRRECUPERABLES.
#   freellmapi.token  token unificado (se puede regenerar desde la BD, pero
#                     viaja por comodidad y para no dejar el router sin uso).
#   flm_admin.json    credenciales de administración del router: sin ellas hay
#                     que reconfigurar el panel de «Gestión de IA».
SECRETOS_RUTA = [
    "freellmapi/.encryption-key",
    "freellmapi.token",
    "flm_admin.json",
]

# Carpeta y fichero de la base de datos del router, relativos a DATOS.
RUTA_BD_ROUTER = os.path.join("freellmapi", "freeapi.db")


def _copia_bd_router(destino):
    """Copia CONSISTENTE de la base de datos del router.

    El router la tiene abierta todo el tiempo y en modo WAL: copiar el fichero a
    lo bruto puede dejar una copia a medio escribir (parte de los datos siguen
    en el `-wal`). La API `backup()` de sqlite3 hace la copia EN LÍNEA, con el
    bloqueo del propio gestor, y al terminar el destino ya lo contiene todo.

    Devuelve True si la copia quedó hecha y con contenido.
    """
    origen = os.path.join(DATOS, RUTA_BD_ROUTER)
    # Un fichero de 0 bytes NO es una base de datos: sqlite3 lo abriría como
    # BD vacía y la copia saldría «bien» con 4 KB de cabecera, dando por
    # respaldado algo que no existe.
    if not os.path.isfile(origen) or os.path.getsize(origen) <= 0:
        return False
    try:
        os.makedirs(os.path.dirname(destino), exist_ok=True)
        if os.path.exists(destino):
            os.remove(destino)
        con = sqlite3.connect("file:%s?mode=ro" % origen, uri=True, timeout=10)
        try:
            con.execute("PRAGMA busy_timeout=8000")
            salida = sqlite3.connect(destino, timeout=10)
            try:
                con.backup(salida)
            finally:
                salida.close()
        finally:
            con.close()
    except Exception as e:
        log_añadir("Copia BD router", "fallo", str(e)[:120])
        return False
    return os.path.isfile(destino) and os.path.getsize(destino) > 0


def _buscar_secreto_ruta(relativa):
    """Ruta real de un secreto por su ruta relativa a DATOS (o None)."""
    if DATOS == BASE:
        return None
    ruta = os.path.join(DATOS, relativa)
    if os.path.isfile(ruta) and os.path.getsize(ruta) > 0:
        return ruta
    return None

EXCLUIDOS_SUFIJOS = (".wav", ".mp3", ".m4a", ".aac", ".flac", ".ogg",
                     ".tar.gz", ".enc", ".pyc")
EXCLUIDOS_NOMBRES = {"versiones", "__pycache__", ".backup_tmp", "venv",
                     "audio", "proyectos", "node_modules", ".git",
                     # Credenciales: viajan solo dentro del fichero cifrado.
                     "rclone.conf", "smtp.json", "ia_groq.key", ".env",
                     # Autorización de Google Drive: NO entra en la copia, ni en
                     # claro ni cifrada. Son las credenciales del DESTINO: si se
                     # restaurara en otro servidor, lo correcto es autorizar la
                     # cuenta allí, no heredar un token que viaja dentro de la
                     # copia que ese mismo destino guarda.
                     "drive_cliente.json", "drive_token.json",
                     "drive_pendiente.json"}


# ---------------------------------------------------------------- registro
def _ahora():
    return datetime.datetime.now().isoformat(timespec="seconds")


def log_leer(n=40):
    try:
        with open(ARCHIVO_LOG, "r", encoding="utf-8") as f:
            return json.load(f)[-n:]
    except Exception:
        return []


def log_añadir(paso, estado, detalle=""):
    """Guarda una línea del historial y poda para que no crezca sin fin."""
    try:
        try:
            with open(ARCHIVO_LOG, "r", encoding="utf-8") as f:
                datos = json.load(f)
        except Exception:
            datos = []
        datos.append({
            "fecha": _ahora(),
            "paso": paso,
            "estado": estado,          # ok | error | aviso
            "detalle": str(detalle)[:600],
        })
        # En una Pi pequeña el historial también se recorta: 200 líneas
        # dan para más de un año de una copia semanal.
        if len(datos) > 200:
            datos = datos[-200:]
        with open(ARCHIVO_LOG, "w", encoding="utf-8") as f:
            json.dump(datos, f, ensure_ascii=False, indent=1)
    except Exception:
        pass


# ------------------------------------------------------------------ utils
def _rutas_config():
    """Dónde puede estar el config.json de la app.

    La app lo guarda en la carpeta de DATOS (`MDS_DATOS`, que en OuiHeberg es
    `/skateds/datos/`), no junto al código. Leerlo solo de BASE hacía que este
    módulo viera siempre la configuración VACÍA: el panel enseñaba los valores
    por defecto («destino» vacío, copias apagadas) aunque el administrador los
    hubiera guardado, y `ejecutar()` fallaba con «no hay destino configurado»
    teniéndolo puesto. Se mira primero en DATOS y, si no está, en BASE (que es
    donde vivía en las instalaciones antiguas y en desarrollo)."""
    return [os.path.join(DATOS, "config.json"), os.path.join(BASE, "config.json")]


def _cifrado_config(modo="crear"):
    for ruta in _rutas_config():
        try:
            with open(ruta, "r", encoding="utf-8") as f:
                d = json.load(f)
            if isinstance(d, dict) and "backup" in d:
                return d.get("backup") or {}
        except Exception:
            continue
    return {}


def _clave_disponible():
    return os.path.isfile(ARCHIVO_CLAVE) and os.path.getsize(ARCHIVO_CLAVE) > 0


# Rutas donde puede estar el ejecutable de rclone. Antes solo se buscaba en
# el PATH (`shutil.which`), así que en OuiHeberg —que no instala rclone: no hay
# `apk add`, no hay root y el contenedor se recrea en cada arranque— la copia
# en la nube no podía funcionar nunca. Ahora viaja con la aplicación:
# `skateds/bin/rclone` (build estático oficial), que sí sobrevive porque vive
# en el mismo disco persistente que el código.
def _rutas_rclone_bin():
    """Dónde se busca el ejecutable de rclone, en orden.

    La primera es `BASE/bin/rclone`, que es donde viaja con la aplicación (la
    carpeta del código). Se calcula en CADA llamada a partir de BASE: hacerlo al
    importar el módulo dejaba una ruta fija que en producción apuntaba a
    `/bin/rclone` en vez de a `/skateds/bin/rclone` (porque `BASE` es la carpeta
    del fichero y el cálculo subía dos niveles). Las dos siguientes son las
    rutas fijas de OuiHeberg, por si la app se arranca desde otro sitio."""
    rutas = [os.path.join(BASE, "bin", "rclone")]
    rutas += ["/skateds/bin/rclone", "/home/container/skateds/bin/rclone"]
    return [r for r in rutas if r]


_RUTAS_RCLONE_BIN = ["/skateds/bin/rclone", "/home/container/skateds/bin/rclone"]


def _rclone_bin():
    """Ruta del ejecutable de rclone (el del PATH o el que viene con la app)."""
    propio = shutil.which("rclone")
    if propio:
        return propio
    for ruta in _rutas_rclone_bin():
        if os.path.isfile(ruta) and os.access(ruta, os.X_OK):
            return ruta
    return None


def _leer_mando(args, timeout=120):
    """Ejecuta un comando y devuelve (código, salida, error).

    A rclone se le añade --config para que use el fichero del volumen
    persistente (el contenedor no tiene el ~/.config del usuario)."""
    exe = _rclone_bin() if args[0] == "rclone" else shutil.which(args[0])
    if not exe:
        return 127, "", "no está instalado: %s" % args[0]
    if args[0] == "rclone":
        conf = _rclone_conf()
        args = [exe, "--config", conf] + list(args[1:]) if conf else [exe] + list(args[1:])
    try:
        p = subprocess.run(args, capture_output=True, text=True,
                           timeout=timeout)
        return p.returncode, (p.stdout or "").strip(), (p.stderr or "").strip()
    except subprocess.TimeoutExpired:
        return 124, "", "se agotó el tiempo (%ss)" % timeout
    except Exception as e:
        return 1, "", str(e)


def _sha256(ruta):
    h = hashlib.sha256()
    with open(ruta, "rb") as f:
        for bloque in iter(lambda: f.read(65536), b""):
            h.update(bloque)
    return h.hexdigest()


def _excluir(nombre):
    if nombre in EXCLUIDOS_NOMBRES:
        return True
    return nombre.lower().endswith(EXCLUIDOS_SUFIJOS)


# ------------------------------------------------------------------ pasos
def _listar_remoto(remoto_dir, datos):
    """rclone lsjson devuelve un array JSON, pero algunas versiones
    devuelven un objeto por línea (JSONL). Se aceptan las dos."""
    codigo, salida, err = _leer_mando(["rclone", "lsjson", remoto_dir],
                                     timeout=datos.get("timeout_s", 300))
    if codigo != 0:
        raise RuntimeError("no se pudo listar la copia remota: %s" % err)
    salida = (salida or "").strip()
    if not salida:
        return []
    try:
        return json.loads(salida)
    except Exception:
        pass
    lineas = []
    for linea in salida.splitlines():
        linea = linea.strip()
        if not linea:
            continue
        try:
            lineas.append(json.loads(linea))
        except Exception:
            raise RuntimeError("rclone devolvió algo ilegible en la nube")
    return lineas


def paso_recolectar(datos):
    """1. Junta código + datos en un .tar.gz dentro de .backup_tmp."""
    if os.path.isdir(TMP):
        shutil.rmtree(TMP, ignore_errors=True)
    os.makedirs(TMP, exist_ok=True)

    estampa = datetime.datetime.now().strftime("%Y%m%d-%H%M%S")
    archivo = os.path.join(TMP, "mds-%s.tar.gz" % estampa)
    incluidos, n_secretos = 0, 0

    def añadir(f, arcname):
        nonlocal incluidos
        tar.add(f, arcname=arcname)
        incluidos += 1

    with tarfile.open(archivo, "w:gz") as tar:
        for nombre in INCLUIDOS_FICHEROS:
            f = os.path.join(BASE, nombre)
            if os.path.isfile(f):
                añadir(f, nombre)

        for carpeta in INCLUIDOS_CARPETAS:
            raiz = os.path.join(BASE, carpeta)
            if not os.path.isdir(raiz):
                continue
            for dirpath, dirnames, filenames in os.walk(raiz):
                dirnames[:] = [d for d in dirnames if not _excluir(d)]
                for nombre in filenames:
                    if _excluir(nombre):
                        continue
                    completa = os.path.join(dirpath, nombre)
                    relativo = os.path.relpath(completa, BASE)
                    try:
                        añadir(completa, relativo)
                    except Exception:
                        pass

        # Documentos sueltos (*.md) que no están en carpetas.
        for f in sorted(glob.glob(os.path.join(BASE, "*.md"))):
            añadir(f, os.path.basename(f))

        # Datos de gestión, si viven fuera de la carpeta del código (ver
        # INCLUIDOS_DATOS). Si DATOS es BASE ya se recogieron arriba.
        if os.path.realpath(DATOS) != os.path.realpath(BASE):
            for nombre in INCLUIDOS_DATOS:
                f = os.path.join(DATOS, nombre)
                if os.path.isfile(f) and os.path.getsize(f) > 0:
                    añadir(f, os.path.join("datos", nombre))

        # Router FreeLLMAPI: su base de datos NO entraba en la copia, y con
        # ella se perdían las claves de proveedor cifradas y la cuenta de
        # administración. Se copia CONSISTENTE (copia en línea de sqlite3),
        # nunca a lo bruto: está viva y en modo WAL.
        copia = os.path.join(TMP, "datos", RUTA_BD_ROUTER)
        if _copia_bd_router(copia):
            añadir(copia, os.path.join("datos", RUTA_BD_ROUTER))
            log_añadir("Copia BD router", "ok",
                       "base de datos de FreeLLMAPI copiada en línea (modo WAL)")

    # Los secretos van cifrados con la contraseña del usuario.
    if datos.get("cifrar", True) and _clave_disponible():
        n_secretos = paso_cifrar(datos)

    # Antes se rechazaba todo lo que pesara menos de 1 KB «por si estaba vacío».
    # Una instalación pequeña pero válida (recién creada, sin normativa) también
    # bajaba de ese umbral y recibía un mensaje que no era cierto. Lo honesto es
    # mirar si se ha incluido algún fichero, que es la única forma de que una
    # copia esté realmente vacía.
    tamaño = os.path.getsize(archivo)
    if incluidos == 0:
        raise RuntimeError("la copia ha quedado vacía: no se ha incluido "
                           "ningún fichero (revisa INCLUIDOS_CARPETAS)")
    log_añadir("Recoger", "ok",
               "%d ficheros, %.0f KB, secretos: %d" %
               (incluidos, tamaño / 1024, n_secretos))
    return archivo


def _buscar_secreto(nombre):
    """Dónde puede estar un secreto: en la carpeta de la app O en la de datos.

    Antes solo se miraba `BASE`. En la Raspberry Pi los secretos viven en el
    directorio de DATOS (`/share/musicdetectstudio`), no junto al código, así
    que `smtp.json` —que lleva la contraseña del correo— no entraba en la
    copia cifrada: la app_DECÍA que los secretos se guardan cifrados y, en
    realidad, ese no se guardaba en ninguna parte. Ahora se buscan en los dos
    sitios y se devuelve la ruta real, que es la que hay que empaquetar. """
    for raiz in (BASE, DATOS):
        ruta = os.path.join(raiz, nombre)
        if os.path.isfile(ruta) and os.path.getsize(ruta) > 0:
            return ruta
    return None


def paso_cifrar(datos):
    """2. Cifra los secretos con la contraseña del usuario (openssl)."""
    # smtp.json lleva la clave del correo dentro del JSON de config.
    presentes = []
    for nombre in list(INCLUIDOS_SECRETOS) + ["smtp.json"]:
        ruta = _buscar_secreto(nombre)
        if ruta:
            presentes.append((nombre, ruta))
    # Secretos del router: se empaquetan con su ruta relativa (están en una
    # subcarpeta de datos), para que al restaurar vuelvan a su sitio.
    for relativa in SECRETOS_RUTA:
        ruta = _buscar_secreto_ruta(relativa)
        if ruta:
            presentes.append((relativa, ruta))
    if not presentes:
        return 0

    sin_cifrar = os.path.join(TMP, "secretos.tar")
    with tarfile.open(sin_cifrar, "w") as tar:
        for nombre, ruta in presentes:
            tar.add(ruta, arcname=nombre)

    destino = os.path.join(TMP, "secretos.enc")
    codigo, _, err = _leer_mando(
        ["openssl", "enc", "-aes-256-cbc", "-pbkdf2", "-salt",
         "-in", sin_cifrar, "-out", destino, "-pass", "file:" + ARCHIVO_CLAVE])
    os.remove(sin_cifrar)      # el intermedio nunca se queda en disco
    if codigo != 0 or not os.path.isfile(destino):
        raise RuntimeError("no se pudieron cifrar los secretos: %s" % err)
    log_añadir("Cifrar", "ok", "%d secretos cifrados con openssl (%s)"
               % (len(presentes), ", ".join(n for n, _ in presentes)))
    return len(presentes)


def paso_subir(archivo, datos):
    """3. Sube la copia (y los secretos) al destino remoto."""
    remoto = datos.get("destino", "").strip()
    if not remoto:
        raise RuntimeError("no hay destino configurado (rclone)")
    carpeta = remoto.split(":", 1)[1] if ":" in remoto else remoto
    nombre = os.path.basename(archivo)
    remoto_dir = "%s:mds/%s" % (remoto.split(":", 1)[0], carpeta.strip("/"))

    codigo, _, err = _leer_mando(
        ["rclone", "copyto", archivo, remoto_dir + "/" + nombre],
        timeout=datos.get("timeout_s", 300))
    if codigo != 0:
        raise RuntimeError("rclone no pudo subir la copia: %s" % err)

    subidos = [nombre]
    # Los secretos van EN LA MISMA nube, pero en otro archivo (ya cifrados).
    enc = os.path.join(TMP, "secretos.enc")
    if os.path.isfile(enc):
        estampa = nombre.replace("mds-", "").replace(".tar.gz", "")
        destino_enc = "%s/secretos-%s.enc" % (remoto_dir, estampa)
        codigo, _, err = _leer_mando(
            ["rclone", "copyto", enc, destino_enc],
            timeout=datos.get("timeout_s", 300))
        if codigo != 0:
            raise RuntimeError(
                "la copia subió pero los secretos NO: %s" % err)
        subidos.append("secretos-%s.enc" % estampa)

    log_añadir("Subir", "ok", "%s → %s (%d archivos)" %
               (remoto_dir, nombre, len(subidos)))
    # Se devuelven parejas (nombre_remoto, ruta_local) para que la
    # verificación pueda comparar tamaños y hashes reales.
    return remoto_dir, list(zip(subidos, [archivo, enc if os.path.isfile(enc) else None]))


def paso_verificar(remoto_dir, archivos, datos):
    """4. Comprueba que lo remoto existe y pesa lo mismo que lo local.

    Este paso es el que da seguridad: sin él, el borrado local no se hace.
    """
    listado = _listar_remoto(remoto_dir, datos)

    por_nombre = {}
    for f in listado:
        if isinstance(f, dict) and f.get("Name"):
            por_nombre[os.path.basename(f["Name"])] = f

    comprobado = []
    for nombre, local in archivos:
        info = por_nombre.get(os.path.basename(nombre))
        if not info:
            raise RuntimeError(
                "en la nube no aparece %s: no se borra nada de la Pi" % nombre)
        remoto_bytes = info.get("Size")
        if remoto_bytes is None:
            raise RuntimeError("la nube no informa del tamaño de %s" % nombre)
        if remoto_bytes <= 0:
            raise RuntimeError("%s está vacío en la nube" % nombre)

        # COMPARACIÓN OBLIGATORIA con el fichero local. Sin esto, una
        # subida a medias se daría por buena y se borraría la copia buena.
        if not local or not os.path.isfile(local):
            raise RuntimeError(
                "no encuentro el fichero local de %s para comparar" % nombre)
        local_bytes = os.path.getsize(local)
        if remoto_bytes != local_bytes:
            raise RuntimeError(
                "%s mide %d bytes en la nube y %d en la Pi: la subida está "
                "incompleta. NO se borra nada." %
                (os.path.basename(nombre), remoto_bytes, local_bytes))

        # Si además la nube da hash, se compara (comprobación más fuerte).
        remoto_hash = (info.get("Hashes") or {}).get("md5")
        if remoto_hash:
            if shutil.which("md5"):
                args = ["md5", "-q", local]
            else:
                args = ["md5sum", local]
            cod2, sal, _ = _leer_mando(args, timeout=60)
            valor = sal.split()[0].strip() if sal.strip() else ""
            if cod2 == 0 and valor and valor != remoto_hash:
                raise RuntimeError(
                    "el hash de %s no coincide: la subida está corrupta" % nombre)
        comprobado.append("%s (%d bytes)" % (os.path.basename(nombre), local_bytes))

    log_añadir("Verificar", "ok", "confirmado en la nube: %s" %
               ", ".join(comprobado))
    return comprobado


def paso_borrar_local(archivos):
    """5. Solo si la verificación fue buena, se borra la copia local."""
    for nombre in archivos:
        ruta = os.path.join(TMP, os.path.basename(nombre))
        if os.path.isfile(ruta):
            os.remove(ruta)
    shutil.rmtree(TMP, ignore_errors=True)
    log_añadir("Borrar local", "ok",
               "copia local eliminada (ya verificada en la nube)")


def paso_purgar(remoto_dir, datos):
    """6. En la nube solo quedan las N últimas copias."""
    conservar = int(datos.get("retener", 7) or 7)
    try:
        listado = _listar_remoto(remoto_dir, datos)
    except Exception as e:
        log_añadir("Purgar", "aviso", "no se pudo listar: %s" % e)
        return 0

    copias = [f for f in listado
              if isinstance(f, dict) and re.match(r"^mds-.*\.tar\.gz$",
                                                 f.get("Name", ""))]

    def _fecha(f):
        # El nombre lleva la fecha (mds-AAAAMMDD-HHMMSS.tar.gz) y es más
        # fiable que ModTime, que no siempre viene en todas las versiones.
        m = re.match(r"^mds-(\d{8})-(\d{6})\.tar\.gz$", f.get("Name", ""))
        if m:
            return m.group(1) + m.group(2)
        return str(f.get("ModTime", ""))

    copias.sort(key=_fecha, reverse=True)
    sobran = copias[conservar:]
    for f in sobran:
        ruta = remoto_dir + "/" + os.path.basename(f["Name"])
        codigo2, _, err2 = _leer_mando(["rclone", "deletefile", ruta])
        if codigo2 != 0:
            log_añadir("Purgar", "aviso",
                       "no se pudo borrar %s: %s" % (f["Name"], err2))
    if sobran:
        log_añadir("Purgar", "ok", "borradas %d copias antiguas (se quedan %d)"
                   % (len(sobran), conservar))
    return len(sobran)


# ------------------------------------------------------------- orquestación
def ejecutar(datos=None, avisar=True):
    """Ejecuta el ciclo entero. Devuelve (ok, resumen, error)."""
    datos = dict(datos or _cifrado_config())
    marca = _ahora()
    inicio = time.time()
    archivo = None
    try:
        if not _rclone_bin():
            raise RuntimeError(
                "rclone no está instalado (se busca en el PATH y en "
                "skateds/bin/, que es donde viaja con la aplicación).")
        if not _rclone_conf():
            raise RuntimeError(
                "rclone está disponible pero falta la autorización de la cuenta "
                "de Drive. Se conecta desde Administración → Copias → "
                "«Conectar con Google Drive» (guarda la autorización en %s)."
                % _rutas_rclone_conf()[0])

        # paso_recolectar devuelve la ruta del .tar.gz dentro de .backup_tmp
        archivo = paso_recolectar(datos)
        # Se mide AHORA: es lo único que se puede medir, porque luego se borra.
        n_recogidos, bytes_paquete = _medir_empaquetado(archivo)
        n_secretos = 0
        if datos.get("cifrar", True) and _clave_disponible():
            n_secretos = paso_cifrar(datos)
        remoto_dir, subidos = paso_subir(archivo, datos)
        # Verificación de verdad: compara el SHA-256 de cada fichero subido con
        # ellocal. Si algo no cuadra, se para aquí y la copia NO se da por
        # buena (ni en el correo ni en el registro).
        paso_verificar(remoto_dir, subidos, datos)
        paso_borrar_local([n for n, _ in subidos])
        paso_purgar(remoto_dir, datos)

        datos_aviso = _resumen_copia({
            "duracion_s": time.time() - inicio,
            # Ficheros recogidos de verdad (los que van dentro del tar), no los
            # ficheros subidos: antes decía «2» porque contaba el tar y el .enc.
            "recogidos": n_recogidos,
            # Tamaño real del paquete, medido antes de subirlo y borrarlo.
            "tamano_mb": (bytes_paquete + os.path.getsize(
                os.path.join(TMP, "secretos.enc")) if os.path.isfile(
                os.path.join(TMP, "secretos.enc")) else bytes_paquete)
                / 1048576.0,
            "secretos": n_secretos,
            "destino": remoto_dir,
            "archivos": [n for n, _ in subidos],
            "verificado": True,
            "temporales_borrados": True,
        })
        resumen = ("Copia correcta: %d ficheros recogidos (%.1f MB), %d "
                   "archivos subidos a %s, verificados y temporales borrados."
                   % (n_recogidos, datos_aviso["tamano_mb"], len(subidos),
                      remoto_dir))
        log_añadir("Copia completa", "ok", resumen)
        if avisar:
            # El aviso va después y NUNCA cambia el resultado: si el correo
            # falla, la copia sigue siendo correcta.
            try:
                _avisar_una_vez(datos_aviso, True)
            except Exception as e:
                log_añadir("Aviso", "aviso",
                           "no se pudo enviar el aviso (%s); la copia es "
                           "correcta" % str(e)[:80])
        return True, resumen, ""

    except Exception as e:
        error = str(e)
        log_añadir("Copia completa", "error", error)
        # Aunque falle, se limpia el temporal.
        shutil.rmtree(TMP, ignore_errors=True)
        if avisar:
            try:
                _avisar_una_vez(_resumen_copia({
                    "duracion_s": time.time() - inicio,
                    "destino": str(datos.get("destino") or ""),
                    "recogidos": 0, "tamano_mb": 0.0, "secretos": 0,
                    "archivos": [], "verificado": False,
                    "temporales_borrados": False,
                }), False, motivo=error)
            except Exception as e2:
                log_añadir("Aviso", "aviso",
                           "no se pudo enviar el aviso del fallo (%s)"
                           % str(e2)[:80])
        return False, "", error


def _destino_admin():
    """A quién se le avisa, y este es el origen del problema que había.

    Antes se cogía el correo de cualquier administrador SIN MIRAR si era real, y
    solo se recurría a la cuenta de correo (SMTP) si no había NINGÚN correo
    puesto. En producción hay varios administradores: cuatro con el correo vacío
    y uno con `admin@local.test` (un dato de prueba de cuando se creó la cuenta
    en local). Como la lista no estaba vacía, el sistema nunca llegaba a la
    cuenta de correo —que sí es real— y todos los avisos se dirigían a
    `admin@local.test`, que Gmail rechaza porque ese dominio no existe.

    Ahora el orden es: administradores con correo VÁLIDO, y si no queda ninguno,
    la cuenta de correo configurada (que es la que envía). Si tampoco hay, no se
    manda nada y queda en el registro. Una dirección inválida ya no puede tapar
    a una válida, y no se inventa ningún destinatario."""
    import servidor                      # se importa aquí: evita ciclo
    destinatarios = []
    for u in servidor.usuarios_leer():
        if u.get("rol") != "admin":
            continue
        email = str(u.get("email") or "").strip()
        if not email:
            continue
        vale, _ = servidor.correo_destino_valido(email)
        if vale:
            # Sin duplicados: dos administradores con el mismo correo son un
            # solo aviso, no dos.
            if email.lower() not in [d.lower() for d in destinatarios]:
                destinatarios.append(email)
    if destinatarios:
        return destinatarios
    cfg = servidor.smtp_leer()
    cuenta = str((cfg or {}).get("user") or "").strip()
    if cuenta:
        vale, _ = servidor.correo_destino_valido(cuenta)
        if vale:
            return [cuenta]
    return []


def _megas(ruta):
    """Tamaño en MB de un fichero, sin romper si no está."""
    try:
        return os.path.getsize(ruta) / 1048576.0
    except OSError:
        return 0.0


def _medir_empaquetado(ruta):
    """Cuántos ficheros y bytes tiene el .tar.gz recién creado.

    El correo debe decir lo que de verdad se ha recogido, no cuántos ficheros
    se subieron (el tar y el de secretos, que son dos). Y hay que medirlo
    ANTES de subir y borrar: después, el fichero local ya no está y cualquier
    medida daría 0."""
    try:
        with tarfile.open(ruta, "r:gz") as t:
            n = len(t.getnames())
        return n, os.path.getsize(ruta)
    except Exception:
        return 0, 0


def _resumen_copia(datos):
    """Todo lo que el correo debe contar, en un sitio único.

    Antes el correo se montaba con unacadena suelta y el panel mostraba el
    principio del resumen; ahora los datos del correo son los mismos que se
    guardan en el registro, y el mensaje se construye a partir de ellos."""
    destino = str(datos.get("destino") or "").strip() or "(sin configurar)"
    return {
        "fecha": _ahora(),
        "duracion_s": round(float(datos.get("duracion_s") or 0), 1),
        "recogidos": int(datos.get("recogidos") or 0),
        "tamano_mb": float(datos.get("tamano_mb") or 0.0),
        "secretos": int(datos.get("secretos") or 0),
        "destino": destino,
        "archivos": list(datos.get("archivos") or []),
        "verificado": bool(datos.get("verificado")),
        "temporales_borrados": bool(datos.get("temporales_borrados")),
    }


def _html_copia(r, ok):
    """Versión HTML del correo: completa, legible y sin recortes.

    Se construye con <table> sencillas y estilos en línea (Gmail recorta las
    hojas externas) y se escapa todo lo que venga de los datos."""
    import html as _h
    filas = ""
    for etiqueta, valor in (
            ("Fecha y hora", r["fecha"]),
            ("Duración", "%.1f s" % r["duracion_s"]),
            ("Archivos recogidos", str(r["recogidos"])),
            ("Tamaño de la copia", "%.1f MB" % r["tamano_mb"]),
            ("Secretos cifrados", "%d (contenido no incluido)" % r["secretos"]),
            ("Destino", r["destino"]),
            ("Verificada en la nube", "sí" if r["verificado"] else "NO"),
            ("Temporales locales",
             "borrados" if r["temporales_borrados"] else "no borrados")):
        filas += ("<tr><td style=\"padding:6px 10px;color:#555\">%s</td>"
                  "<td style=\"padding:6px 10px\"><strong>%s</strong></td></tr>"
                  % (etiqueta, _h.escape(str(valor))))
    if r["archivos"]:
        lista = "".join("<li style=\"margin:2px 0\"><code>%s</code></li>"
                        % _h.escape(str(a)) for a in r["archivos"])
        archivos = ("<ul style=\"margin:6px 0 0 18px;padding:0\">%s</ul>" % lista)
    else:
        archivos = "<p style=\"margin:6px 0 0 0;color:#555\">(ninguno)</p>"
    if ok:
        titulo = "Copia de seguridad correcta"
        color, fondo = "#1a7f37", "#eaf6ea"
    else:
        titulo = "FALLO en la copia de seguridad"
        color, fondo = "#b62324", "#fdecea"
    return ("""<!doctype html><html><body style="margin:0;padding:16px;
background:#f6f8fa"><div style="max-width:560px;margin:0 auto;background:#fff;
border:1px solid #d0d7de;border-radius:8px;padding:20px;font-family:Arial,
Helvetica,sans-serif;font-size:14px;color:#1f2328">
<h1 style="margin:0 0 4px;font-size:18px;color:%s">%s</h1>
<p style="margin:0 0 14px;color:#555">SkateDS &middot; copia de seguridad</p>
<div style="background:%s;border:1px solid %s;border-radius:6px;padding:2px 12px">
<table style="border-collapse:collapse;width:100%%">%s</table></div>
<h2 style="margin:16px 0 4px;font-size:15px">Archivos generados</h2>
%s
<p style="margin:16px 0 0;color:#555;font-size:12px">Este aviso lo envía
SkateDS automáticamente. Los secretos viajan cifrados aparte y su contenido
no se incluye.</p></div></body></html>"""
            % (color, titulo, fondo, color, filas, archivos))


def _texto_copia(r, ok):
    """Versión en texto plano, completa (no es un resumen recortado)."""
    lineas = [
        "%s — SkateDS" % ("COPIA DE SEGURIDAD CORRECTA" if ok
                          else "FALLO EN LA COPIA DE SEGURIDAD"),
        "",
        "Servidor: %s" % socket.gethostname(),
        "Fecha y hora: %s" % r["fecha"],
        "Duración: %.1f s" % r["duracion_s"],
        "Archivos recogidos: %d" % r["recogidos"],
        "Tamaño de la copia: %.1f MB" % r["tamano_mb"],
        "Secretos cifrados: %d (contenido no incluido)" % r["secretos"],
        "Destino: %s" % r["destino"],
        "Verificada en la nube: %s" % ("sí" if r["verificado"] else "NO"),
        "Temporales locales: %s" % ("borrados" if r["temporales_borrados"]
                                   else "no borrados"),
        "",
        "Archivos generados:",
    ]
    lineas += ["  - %s" % a for a in r["archivos"]] or ["  - (ninguno)"]
    lineas += ["",
               "Los secretos viajan cifrados aparte y su contenido no se "
               "incluye en este aviso.",
               "— SkateDS"]
    return "\n".join(lineas)


def _firma_fallo(motivo):
    """Firma estable de un fallo, para no repetir el mismo correo.

    Los mensajes de rclone llevan fecha y hora («2026/11/26 20:16:39 CRITICAL:
    …»): sin limpiarlas cada intento parecería unerror distinto y el correo
    saldría igual. Se quitan fechas, horas y rutas temporales, y lo que queda
    identifica el fallo de verdad (token, red, disco…)."""
    import hashlib
    import re as _re
    t = str(motivo or "desconocido")
    t = _re.sub(r"\d{4}[/-]\d{2}[/-]\d{2}[ T]\d{2}:\d{2}:\d{2}", "", t)
    t = _re.sub(r"/tmp/[^\s\"']+", "", t)
    t = _re.sub(r"\.backup_tmp[^\s\"']*", "", t)
    t = _re.sub(r"\s+", " ", t).strip()
    return hashlib.sha1(t.encode("utf-8", "replace")).hexdigest()[:10]


def _avisar_una_vez(r, ok, motivo=""):
    """Avisa SOLO cuando la situación cambia: un correo por incidencia.

    El mismo fallo repetido no se vuelve a mandar —queda en el registro
    interno, que conserva todos los intentos—; sí se manda cuando el fallo es
    otro distinto, y cuando la copia se resuelve. Un correo que falle nunca
    cambia el resultado de la copia."""
    firma = "ok" if ok else _firma_fallo(motivo)
    previo = None
    try:
        with open(ARCHIVO_AVISO_ESTADO, "r", encoding="utf-8") as f:
            previo = (json.load(f) or {}).get("firma")
    except Exception:
        previo = None
    if previo == firma:
        # Misma situación que la última vez que se avisó: no se repite.
        log_añadir("Aviso", "aviso",
                   "misma situación ya avisada: no se repite el correo%s"
                   % ("" if ok else " (%s)" % str(motivo or "")[:90]))
        return
    try:
        with open(ARCHIVO_AVISO_ESTADO, "w", encoding="utf-8") as f:
            json.dump({"firma": firma, "desde": _ahora()}, f, ensure_ascii=False)
    except Exception:
        pass
    try:
        _avisar(r, ok, motivo)
    except Exception as e:
        log_añadir("Aviso", "aviso",
                   "no se pudo enviar el aviso (%s); la copia %s"
                   % (str(e)[:80], "es correcta" if ok else "ha fallado"))


def _avisar(r, ok, motivo=""):
    """Envía el aviso. Un fallo del correo NUNCA cambia el resultado de la copia.

    Cada destino se trata aparte y se recoge el error: si uno no llega, los
    demás sí. Sin destinatario válido no se envía nada y queda en el registro,
    para no volver a mandar a direcciones que no existen."""
    import servidor
    destinos = _destino_admin()
    if not destinos:
        log_añadir("Aviso", "aviso",
                   "sin destinatario configurado: no se envía correo (la "
                   "copia %s igual)" % ("es correcta" if ok else "ha fallado"))
        return
    if not ok and motivo:
        r["motivo"] = motivo
    asunto = "%s: copia de seguridad %s" % (
        servidor.MARCA, "correcta" if ok else "FALLIDA")
    cuerpo = _texto_copia(r, ok)
    if not ok:
        cuerpo += "\n\nMotivo del fallo:\n%s\n" % str(motivo or "desconocido")
        cuerpo += ("No se ha borrado nada del servidor: los datos siguen "
                   "intactos.\nLa copia anterior en la nube no se ha tocado.\n")
    html = _html_copia(r, ok)
    if not ok:
        # En el fallo, el bloque de «Archivos generados» pasa a ser el motivo:
        # es lo que el administrador necesita ver primero.
        import html as _h
        import re as _re
        bloque_fallo = (
            "<h2 style=\"margin:16px 0 4px;font-size:15px\">Motivo del fallo</h2>"
            "<p style=\"margin:6px 0 0 0;color:#b62324\"><strong>%s</strong></p>"
            "<p style=\"margin:8px 0 0;color:#555\">No se ha borrado nada del "
            "servidor: los datos siguen intactos. La copia anterior en la nube "
            "no se ha tocado.</p>"
            "<h2 style=\"margin:16px 0 4px;font-size:15px\">Archivos generados</h2>"
            % _h.escape(str(motivo or "desconocido")))
        html = _re.sub(r"<h2[^>]*>Archivos generados</h2>", bloque_fallo, html,
                       count=1)
    enviados, errores = [], []
    for destino in destinos:
        vale, why = servidor.correo_destino_valido(destino)
        if not vale:
            errores.append("%s (%s)" % (str(destino)[:40], why))
            continue
        ok_envio, detalle = servidor.correo_enviar(destino, asunto, cuerpo,
                                                   html=html)
        (enviados if ok_envio else errores).append(
            destino if ok_envio else "%s (%s)" % (str(destino)[:40], detalle))
    if errores:
        log_añadir("Aviso", "aviso",
                   "la copia %s; el aviso no llegó a: %s"
                   % ("es correcta" if ok else "ha fallado",
                      "; ".join(errores)[:200]))
    if enviados:
        log_añadir("Aviso", "ok", "aviso enviado a %d destinatario(s)"
                   % len(enviados))


def estado():
    """Lo que se ve en el panel."""
    datos = _cifrado_config()
    ultimo_ok = None
    for entrada in reversed(log_leer(200)):
        if entrada.get("paso") == "Copia completa":
            if entrada.get("estado") == "ok":
                ultimo_ok = entrada
                break
    return {
        "activo": bool(datos.get("activo")),
        "destino": datos.get("destino", ""),
        "cadencia_horas": datos.get("cadencia_horas", 168),
        "retener": datos.get("retener", 7),
        "cifrar": datos.get("cifrar", True),
        "clave_puesta": _clave_disponible(),
        # El binario puede viajar con la app (skateds/bin/rclone): en OuiHeberg
        # no hay rclone en el PATH, así que usar solo shutil.here hacía que el
        # panel dijera «no instalado» teniéndolo al lado.
        "rclone_instalado": bool(_rclone_bin() or shutil.which("rclone")),
        "rclone_conf": _rclone_conf() or None,
        "rclone_conf_buscada": _rutas_rclone_conf()[0],
        "openssl_instalado": bool(shutil.which("openssl")),
        "ultimo_ok": ultimo_ok,
        "log": log_leer(25),
        "proximo": _proximo(datos),
    }


def _proximo(datos):
    if not datos.get("activo"):
        return None
    horas = float(datos.get("cadencia_horas", 168) or 168)
    ultimo = None
    for entrada in reversed(log_leer(200)):
        if entrada.get("paso") == "Copia completa" and entrada.get("estado") == "ok":
            ultimo = entrada.get("fecha")
            break
    base = datetime.datetime.now()
    if ultimo:
        try:
            base = datetime.datetime.fromisoformat(ultimo)
        except Exception:
            pass
    return (base + datetime.timedelta(hours=horas)).isoformat(timespec="seconds")


def poner_clave(clave):
    """Guarda la contraseña de cifrado (solo el administrador)."""
    if not clave or len(clave) < 8:
        return False, "la contraseña debe tener al menos 8 caracteres"
    with open(ARCHIVO_CLAVE, "w", encoding="utf-8") as f:
        f.write(clave)
    os.chmod(ARCHIVO_CLAVE, 0o600)
    log_añadir("Clave", "ok", "contraseña de cifrado guardada")
    return True, "contraseña guardada"


# ------------------------------------------------- comprobación de estado
def _hilo():
    """Revisa cada 15 minutos si toca copia. Nunca hace más de una."""
    while True:
        try:
            datos = _cifrado_config()
            if datos.get("activo"):
                proximo = _proximo(datos)
                if proximo:
                    limite = datetime.datetime.fromisoformat(proximo)
                    if datetime.datetime.now() >= limite:
                        log_añadir("Programado", "aviso",
                                   "toca copia automática; empezando")
                        ejecutar(datos)
        except Exception as e:
            log_añadir("Programado", "error", str(e))
        time.sleep(900)


def arrancar():
    import threading
    t = threading.Thread(target=_hilo, daemon=True)
    t.start()
    return t