"""Arranque y supervisión del router FreeLLMAPI dentro de SkateDS.

FreeLLMAPI es un servidor Node que SkateDS usa en `127.0.0.1:31415`. En
OuiHeberg no hay systemd ni shell: el único proceso que existe es el de la
propia aplicación, así que el router se lanza desde aquí (igual que antes se
lanzaba el hilo de las copias de seguridad) y un hilo vigila que siga vivo.

Reglas de este módulo:

- **Un solo router:** antes de lanzar se comprueba que el puerto no esté ya en
  uso y que el PID guardado siga vivo; si algo falla, no se lanza otro. Y la
  decisión de lanzar es **atómica** (cerrojo de módulo + cerrojo de fichero):
  sin eso, dos llamas concurrentes pasaban las dos la prueba del puerto y
  lanzaban un `node` cada una —el segundo caía al 31416 por el fallback de
  puerto del propio router—.
- **Sin credenciales a la vista:** la clave de cifrado (`ENCRYPTION_KEY`) se lee
  del fichero `.encryption-key` que vive junto a la base de datos y se pasa al
  hijo por el entorno. Nunca se imprime ni se registra.
- **Coste 0 y persistente:** Node y el router viven en el paquete
  (`bin/node`, `freellmapi/`) y los datos en `datos/`, que es almacenamiento
  persistente; al reiniciar el contenedor, SkateDS los vuelve a encontrar.
- **Degradación limpia:** si falta algo, no se lanza nada y SkateDS sigue
  funcionando con el resto de proveedores.

Novedades v2 — identidad propia de la instancia (15.16.4):

- **Cuenta de administración propia:** si la base de datos del router está
  recién creada (0 usuarios) y existe `datos/freellmapi/bootstrap.json`
  (0600, `{"email","password"}`), se crea la cuenta con la ruta oficial
  `POST /api/auth/setup` y el fichero se retira. Así la instancia del
  servidor NO hereda la cuenta de una copia de otra instalación.
- **Token unificado sincronizado:** la clave unificada que la propia base de
  datos genera en su arranque se copia a `datos/freellmapi.token` (0600,
  atómico). SkateDS lee de ahí; router y app ya no pueden discrepar.
- **Copia oficial programada:** si la BD no tiene programa de copias, se deja
  activada la copia diaria oficial del router (04:30, retención propia). El
  router la relee cada minuto; la primera copia se hace en el primer tick.
- **Permisos endurecidos:** token, bootstrap y clave de cifrado se devuelven a
  0600 en cada ciclo, por si una copia o restauración los dejó abiertos.
"""

import json
import os
import socket
import sqlite3
import subprocess
import sys
import threading
import time
import urllib.parse
import urllib.request

BASE = os.path.dirname(os.path.abspath(__file__))
DATOS = os.environ.get("MDS_DATOS") or BASE

RUTA_NODE = os.path.join(BASE, "bin", "node")
RUTA_ROUTER = os.path.join(BASE, "freellmapi")
RUTA_ENTRADA = os.path.join(RUTA_ROUTER, "server", "arrancar.mjs")
RUTA_DATOS = os.path.join(DATOS, "freellmapi")
RUTA_BD = os.path.join(RUTA_DATOS, "freeapi.db")
RUTA_CLAVE = os.path.join(RUTA_DATOS, ".encryption-key")
RUTA_CLAVE_NUEVA = RUTA_CLAVE + ".nueva"      # staging: se adopta solo con BD nueva
RUTA_PID = os.path.join(RUTA_DATOS, "router.pid")
RUTA_LOG = os.path.join(DATOS, "freellmapi.log")
RUTA_CONFIG = os.path.join(DATOS, "config.json")
RUTA_TOKEN = os.path.join(DATOS, "freellmapi.token")
RUTA_BOOTSTRAP = os.path.join(RUTA_DATOS, "bootstrap.json")
RUTA_CREDENCIALES_ADMIN = os.path.join(DATOS, "flm_admin.json")
RUTA_CERROJO = os.path.join(RUTA_DATOS, "arranque.lock")

PUERTO_DEFECTO = 31415
HOST = os.environ.get("FL_HOST") or "127.0.0.1"
REVISION = 60          # segundos entre comprobaciones del hilo vigilante

# Cerrojo de arranque. Sin él, el hilo de arranque y el hilo vigilante llamaban
# a la vez a `asegurar()`: los dos pasaban la prueba de «¿está libre el puerto?»
# y lanzaban un `node` cada uno. El segundo caía al 31416 por el *fallback* de
# puerto del propio router, y se quedaba un proceso Node de más (~76 MB)
# compartiendo la base de datos.
#
# Dos cerrojos, cada uno para su carrera:
#   · el de MÓDULO serializa los hilos de este proceso (la carrera real observada);
#   · el de FICHERO cubre que otro proceso llame a la vez (por ejemplo alguien
#     ejecutando `python3 flm_arranque.py` a mano mientras la aplicación corre).
_CERROJO_MODULO = threading.Lock()


def _pid_vivo(pid):
    if not pid or pid <= 0:
        return False
    try:
        os.kill(pid, 0)
        return True
    except OSError:
        return False


def _cerrojo_adquirir():
    """Toma el cerrojo exclusivo entre procesos. True si es nuestro.

    Un cerrojo huérfano (el proceso que lo puso ya no existe) se retira y se
    reintenta una vez: si no, un bloqueo antiguo dejaría el router sin arrancar
    para siempre.
    """
    # La carpeta la crea el router en su primer arranque: si aún no existe,
    # crear el cerrojo fallaría y NADA se lanzaría nunca. Se asegura antes.
    try:
        os.makedirs(os.path.dirname(RUTA_CERROJO), exist_ok=True)
    except OSError:
        return False
    for _ in range(2):
        try:
            fd = os.open(RUTA_CERROJO,
                         os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
        except FileExistsError:
            duenio = None
            try:
                with open(RUTA_CERROJO, "r", encoding="utf-8") as f:
                    duenio = int((f.read() or "0").strip() or 0)
            except (OSError, ValueError):
                duenio = None
            if duenio and duenio != os.getpid() and _pid_vivo(duenio):
                return False                  # lo tiene otro proceso vivo
            try:
                os.remove(RUTA_CERROJO)
            except OSError:
                return False
            continue
        except OSError:
            return False                      # no se pudo crear: no bloqueamos
        try:
            os.write(fd, ("%d\n" % os.getpid()).encode("utf-8"))
        finally:
            os.close(fd)
        return True
    return False


def _cerrojo_soltar():
    try:
        os.remove(RUTA_CERROJO)
    except OSError:
        pass

# Programa de la copia oficial del router (la crea solo si la BD no tiene
# ninguna: una decisión posterior del administrador nunca se sobreescribe).
COPIA_PROGRAMA = {"enabled": True, "time": "04:30", "intervalDays": 1,
                  "backupPath": ""}


def puerto_configurado():
    """El puerto que SkateDS tiene configurado para FreeLLMAPI.

    Sale de `ia.freellmapi_url` en `config.json` (el mismo valor que usa la
    aplicación), para que router y app no puedan discrepar. Si no hay
    configuración o no se entiende, se queda el puerto por defecto.
    """
    try:
        with open(RUTA_CONFIG, "r", encoding="utf-8") as f:
            cfg = json.load(f)
        url = ((cfg.get("ia") or {}).get("freellmapi_url") or "").strip()
        if not url:
            return PUERTO_DEFECTO
        partes = urllib.parse.urlsplit(url if "://" in url else "http://" + url)
        if partes.port:
            return int(partes.port)
    except Exception:
        pass
    return PUERTO_DEFECTO


PUERTO = int(os.environ.get("FL_PORT") or 0) or puerto_configurado()


def instalado():
    """¿Están Node y el router en su sitio y se puede arrancar?

    La base de datos NO se exige: si falta, el router la crea él solo en el
    primer arranque (así es como nace una instalación nueva y limpia).
    """
    return os.path.isfile(RUTA_NODE) and os.path.isfile(RUTA_ENTRADA)


def puerto_libre():
    """True si NADIE escucha ya en el puerto del router."""
    try:
        with socket.create_connection((HOST, PUERTO), timeout=2):
            return False
    except OSError:
        return True


def pid_actual():
    """El PID del router si está vivo, o None."""
    try:
        with open(RUTA_PID, "r", encoding="utf-8") as f:
            pid = int((f.read() or "0").strip() or 0)
    except (OSError, ValueError):
        return None
    return pid if _pid_vivo(pid) else None


def estado():
    """Estado resumido, para el panel y para las comprobaciones."""
    if not instalado():
        return {"instalado": False, "motivo": "faltan bin/node o el router"}
    pid = pid_actual()
    return {"instalado": True, "pid": pid, "puerto": PUERTO,
            "escuchando": not puerto_libre(),
            "bd": os.path.getsize(RUTA_BD) if os.path.isfile(RUTA_BD) else 0}


def _leer_clave():
    """La clave de cifrado del router, sin sacarla de aquí."""
    try:
        with open(RUTA_CLAVE, "r", encoding="utf-8") as f:
            return f.read().strip()
    except OSError:
        return ""


# ------------------------------------------------------------------ v2 ------
# Identidad propia: cuenta de administración, token unificado, copias y
# permisos. Todo idempotente: se puede llamar en cada ciclo sin efecto
# secundario una vez hecho.

def _endurecer_permisos(log=None):
    """Token, bootstrap y clave de cifrado a 0600 (por si una copia, una
    restauración o una subida SFTP los dejó con permisos abiertos)."""
    for ruta in (RUTA_TOKEN, RUTA_BOOTSTRAP, RUTA_CLAVE):
        try:
            if os.path.exists(ruta):
                modo = os.stat(ruta).st_mode & 0o777
                if modo != 0o600:
                    os.chmod(ruta, 0o600)
                    if log:
                        log("permisos corregidos a 0600: %s"
                            % os.path.basename(ruta))
        except OSError:
            pass


def _contar_usuarios():
    """Número de cuentas del router, leyendo SU base de datos en modo
    solo-lectura. None si no se puede saber (sin BD, migraciones en marcha,
    tabla aún no creada)."""
    if not os.path.isfile(RUTA_BD):
        return None
    try:
        con = sqlite3.connect("file:%s?mode=ro" % RUTA_BD, uri=True,
                              timeout=5)
        try:
            con.execute("PRAGMA busy_timeout=5000")
            hay = con.execute(
                "SELECT 1 FROM sqlite_master WHERE type='table' "
                "AND name='users'").fetchone()
            if not hay:
                return None
            n = con.execute("SELECT COUNT(*) FROM users").fetchone()
            return int(n[0]) if n else None
        finally:
            con.close()
    except Exception:
        return None


def _clave_nueva_al_boot(log=None):
    """Adopta `.encryption-key.nueva` mientras no haya cuentas que proteger.

    Cambiar la clave de cifrado de una instalación que ya guarda claves de
    proveedor las dejaría ilegibles: por eso el cambio se hace solo cuando la
    base de datos no tiene ninguna cuenta (ausente, a medio de migrar, o con
    la tabla `users` vacía). Una BD abortada a mitad del arranque se reintenta
    con la clave nueva: si no, el router no podría arrancar NUNCA (exige
    `ENCRYPTION_KEY` en producción).
    """
    if not os.path.isfile(RUTA_CLAVE_NUEVA):
        return
    try:
        usuarios = _contar_usuarios()
        if usuarios:                      # 0 o None → nada que proteger
            os.remove(RUTA_CLAVE_NUEVA)
            if log:
                log("clave nueva DESCARTADA: la BD ya tiene %d cuenta(s) "
                    "con secretos cifrados" % usuarios)
            return
        os.replace(RUTA_CLAVE_NUEVA, RUTA_CLAVE)
        try:
            os.chmod(RUTA_CLAVE, 0o600)
        except OSError:
            pass
        if log:
            log("clave de cifrado nueva adoptada (instalación sin cuentas)")
    except Exception as e:
        if log:
            log("no se pudo gestionar la clave nueva: %s" % e)


def _leer_bootstrap():
    """Las credenciales de arranque (email, password) o (None, None)."""
    try:
        with open(RUTA_BOOTSTRAP, "r", encoding="utf-8") as f:
            d = json.load(f)
        email = str(d.get("email") or "").strip()
        clave = str(d.get("password") or "")
        if email and clave:
            return email, clave
    except Exception:
        pass
    return None, None


def _crear_admin(log=None):
    """Crea la cuenta de administración del router si la instalación es nueva.

    Usa la ruta oficial `POST /api/auth/setup`, que solo acepta la primera
    cuenta (0 usuarios). Tras crearla, el fichero bootstrap se retira y las
    mismas credenciales se dejan en `datos/flm_admin.json` (0600) para que la
    sección «Gestión de IA» de SkateDS entre sin reconfigurar nada.
    """
    try:
        usuarios = _contar_usuarios()
        if usuarios is None:
            return
        if usuarios > 0:
            # Instalación ya reclamada: si aún hubiera un bootstrap colgado
            # (p. ej. de un intento anterior), se retira: ya no sirve.
            if os.path.isfile(RUTA_BOOTSTRAP):
                os.remove(RUTA_BOOTSTRAP)
            return
        email, clave = _leer_bootstrap()
        if not email:
            if log:
                log("router sin cuenta de administración: coloca "
                    "datos/freellmapi/bootstrap.json (0600) para crearla")
            return
        cuerpo = json.dumps({"email": email, "password": clave}).encode()
        req = urllib.request.Request(
            "http://%s:%d/api/auth/setup" % (HOST, PUERTO), data=cuerpo,
            headers={"Content-Type": "application/json"}, method="POST")
        with urllib.request.urlopen(req, timeout=30) as r:
            cod = r.status
        if cod in (200, 201):
            os.remove(RUTA_BOOTSTRAP)
            if log:
                log("cuenta de administración del router creada (%s)"
                    % email)
            # Credenciales para «Gestión de IA», si no hay otras distintas.
            try:
                actual = {}
                if os.path.isfile(RUTA_CREDENCIALES_ADMIN):
                    with open(RUTA_CREDENCIALES_ADMIN, "r",
                              encoding="utf-8") as f:
                        actual = json.load(f)
                if actual.get("email") != email:
                    tmp = RUTA_CREDENCIALES_ADMIN + ".tmp"
                    with open(tmp, "w", encoding="utf-8") as f:
                        json.dump({"email": email, "password": clave}, f,
                                  ensure_ascii=False, indent=1)
                    os.replace(tmp, RUTA_CREDENCIALES_ADMIN)
                    os.chmod(RUTA_CREDENCIALES_ADMIN, 0o600)
                    if log:
                        log("credenciales de Gestión de IA actualizadas")
            except Exception as e:
                if log:
                    log("no se pudieron actualizar las credenciales de "
                        "Gestión de IA: %s" % e)
        else:
            if log:
                log("la creación de la cuenta devolvió HTTP %s" % cod)
    except urllib.error.HTTPError as e:
        if e.code == 409:
            # Ya reclamada entre ciclo y ciclo: el bootstrap ya no sirve.
            try:
                os.remove(RUTA_BOOTSTRAP)
            except OSError:
                pass
        if log:
            log("setup del router: HTTP %s" % e.code)
    except Exception as e:
        if log:
            log("no se pudo crear la cuenta del router: %s" % e)


def _sincronizar_token(log=None):
    """Copia la clave unificada de la BD del router a `freellmapi.token`.

    La clave la genera la propia BD en su primer arranque; SkateDS la lee del
    fichero. Si alguna vez se regenera desde el panel del router, el ciclo
    siguiente del vigilante alinea el fichero solo.
    """
    if not os.path.isfile(RUTA_BD):
        return
    try:
        con = sqlite3.connect("file:%s?mode=ro" % RUTA_BD, uri=True,
                              timeout=5)
        try:
            con.execute("PRAGMA busy_timeout=5000")
            fila = con.execute(
                "SELECT value FROM settings WHERE key='unified_api_key'"
            ).fetchone()
        finally:
            con.close()
        clave_bd = (fila[0] or "").strip() if fila else ""
        if not clave_bd:
            return
        actual = ""
        try:
            with open(RUTA_TOKEN, "r", encoding="utf-8") as f:
                actual = f.read().strip()
        except OSError:
            pass
        if actual == clave_bd:
            return
        tmp = RUTA_TOKEN + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            f.write(clave_bd + "\n")
        os.replace(tmp, RUTA_TOKEN)
        os.chmod(RUTA_TOKEN, 0o600)
        if log:
            log("token unificado sincronizado con la base de datos del "
                "router")
    except Exception as e:
        if log:
            log("no se pudo sincronizar el token: %s" % e)


def _asegurar_copias(log=None):
    """Deja programada la copia oficial del router si no hay ningún programa.

    El router relee su programa cada minuto y genera los volcados él mismo
    (`datos/freellmapi/backups/`, que entran en las copias de SkateDS).
    """
    if not os.path.isfile(RUTA_BD):
        return
    try:
        con = sqlite3.connect(RUTA_BD, timeout=10)
        try:
            con.execute("PRAGMA busy_timeout=8000")
            fila = con.execute(
                "SELECT value FROM settings WHERE key='backup_schedule'"
            ).fetchone()
            if fila is not None:
                return
            con.execute(
                "INSERT INTO settings (key, value) VALUES "
                "('backup_schedule', ?)",
                (json.dumps(COPIA_PROGRAMA),))
            con.commit()
            if log:
                log("copia oficial del router programada (diaria, 04:30)")
        finally:
            con.close()
    except sqlite3.OperationalError as e:
        # Contención puntual con el router (catálogo, peticiones): el próximo
        # ciclo lo reintenta; no es un error de la aplicación.
        if log:
            log("programa de copias pendiente (BD ocupada): %s" % e)
    except Exception as e:
        if log:
            log("no se pudo programar la copia del router: %s" % e)


def _post_arranque(log=None):
    """Todo lo que va después de que el router abra su puerto."""
    _crear_admin(log)
    _sincronizar_token(log)
    _asegurar_copias(log)


def asegurar(log=None):
    """Deja el router en marcha. Devuelve qué ha pasado (para los registros).

    Es idempotente: se puede llamar tantas veces como se quiera (la llama un
    hilo vigilante cada minuto) y nunca lanza un proceso de más.

    **Atómico.** La decisión de lanzar ocurre dentro de los dos cerrojos
    (_CERROJO_MODULO y el de fichero), que es lo que evita el doble arranque:
    antes, dos llamadas concurrentes pasaban las dos la prueba de «puerto
    libre» y lanzaban un `node` cada una.
    """
    with _CERROJO_MODULO:
        if not _cerrojo_adquirir():
            return "arranque en curso en otro proceso"
        try:
            return _asegurar(log)
        finally:
            _cerrojo_soltar()


def _asegurar(log=None):
    """El trabajo de verdad, ya sin carreras: lo llama `asegurar()` con los
    cerrojos puestos."""
    _endurecer_permisos(log)
    _clave_nueva_al_boot(log)
    if not instalado():
        return "no instalado"
    if not puerto_libre():
        _post_arranque(log)
        return "ya en marcha"
    pid = pid_actual()
    if pid:
        _post_arranque(log)
        return "ya en marcha (pid %d)" % pid

    # Versión de Node, una línea de diagnóstico sin secretos.
    version_node = ""
    try:
        v = subprocess.run([RUTA_NODE, "--version"], capture_output=True,
                           text=True, timeout=15)
        version_node = (v.stdout or "").strip()
    except Exception:
        pass

    entorno = dict(os.environ)
    entorno["NODE_ENV"] = "production"
    entorno["FL_PORT"] = str(PUERTO)
    entorno["FL_HOST"] = HOST
    entorno["FREEAPI_DB_PATH"] = RUTA_BD
    entorno["CLIENT_DIST"] = os.path.join(RUTA_ROUTER, "client-dist")
    entorno["FREEAPI_DB_DIR_HARDENING"] = "1"
    clave = _leer_clave()
    if clave:
        entorno["ENCRYPTION_KEY"] = clave
    # El router arranca sin depender de este proceso: si SkateDS se cae, él
    # sigue; y si se cae él, el hilo vigilante lo levanta de nuevo.
    try:
        with open(RUTA_LOG, "a", encoding="utf-8") as salida:
            proc = subprocess.Popen(
                [RUTA_NODE, RUTA_ENTRADA],
                cwd=RUTA_ROUTER, env=entorno, stdin=subprocess.DEVNULL,
                stdout=salida, stderr=subprocess.STDOUT,
                start_new_session=True)
        with open(RUTA_PID, "w", encoding="utf-8") as f:
            f.write("%d\n" % proc.pid)
    except Exception as e:
        if log:
            log("no se pudo lanzar el router: %s" % e)
        return "fallo al lanzar (%s)" % e

    # El router tarda en abrir el puerto (migraciones + catálogo de 400+
    # modelos): se le dan 90 s antes de darlo por perdido. El hilo vigilante
    # vuelve a intentarlo al minuto siguiente si hizo falta.
    for _ in range(45):                      # hasta 90 s para que abra el puerto
        time.sleep(2)
        if not puerto_libre():
            _post_arranque(log)
            if log:
                log("router FreeLLMAPI en marcha (pid %d, %s:%d, node %s)"
                    % (proc.pid, HOST, PUERTO, version_node or "?"))
            return "arrancado (pid %d)" % proc.pid
    if log:
        log("el router no abrió el puerto %d; revisa %s" % (PUERTO, RUTA_LOG))
    return "arrancado pero no responde"


def vigilar(parar=None, log=None):
    """Hilo vigilante: mantiene el router vivo sin lanzarlo dos veces."""
    while True:
        try:
            asegurar(log=log)
        except Exception as e:
            if log:
                log("vigilante del router: %s" % e)
        if parar is not None and parar.is_set():
            return
        time.sleep(REVISION)


if __name__ == "__main__":
    print(asegurar())
