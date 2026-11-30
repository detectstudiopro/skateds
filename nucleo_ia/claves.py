"""Almacén de claves por APLICACIÓN (0600). Nunca entre aplicaciones.

Patrón común de SkateDS (`datos/ia_groq.key`, `datos/ia_nvidia.key`) y
LibraryDS (`config_ia.json` 0600): cada app guarda sus credenciales en su
propio directorio con permisos restrictivos. Este módulo no sabe nada de
dónde vive ninguna otra aplicación y **no contiene ninguna credencial**.

Reglas:
- Los nombres de clave se normalizan (sólo [a-z0-9_.-], sin `..`): un nombre
  no puede salirse del directorio.
- Escritura atómica (tmp + replace) con chmod 0600.
- `leer()` devuelve cadena vacía si no existe: quien llame decide el mensaje.
"""

import os
import re

_NOMBRE = re.compile(r"[^a-z0-9_.-]+")


def nombre_seguro(nombre):
    n = _NOMBRE.sub("-", str(nombre or "").strip().lower()).strip(".-")
    return n[:64]


class AlmacenClaves:
    def __init__(self, dir_app):
        self.dir = str(dir_app)

    def ruta(self, nombre):
        n = nombre_seguro(nombre)
        if not n:
            raise ValueError("nombre de clave vacío o inválido")
        return os.path.join(self.dir, n + ("" if n.endswith(".key")
                                           else ".key"))

    def leer(self, nombre):
        """Contenido de la clave o "" si no existe ilegible."""
        try:
            with open(self.ruta(nombre), "r", encoding="utf-8") as f:
                return f.read().strip()
        except OSError:
            return ""

    def hay(self, nombre):
        return bool(self.leer(nombre))

    def guardar(self, nombre, valor):
        """Escribe la clave con permisos 0600 (atómico)."""
        ruta = self.ruta(nombre)
        os.makedirs(os.path.dirname(ruta) or ".", exist_ok=True)
        tmp = ruta + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            f.write(str(valor or "").strip() + "\n")
        try:
            os.chmod(tmp, 0o600)
        except OSError:
            pass
        os.replace(tmp, ruta)
        try:
            os.chmod(ruta, 0o600)
        except OSError:
            pass
        return ruta

    def borrar(self, nombre):
        try:
            os.remove(self.ruta(nombre))
            return True
        except OSError:
            return False
