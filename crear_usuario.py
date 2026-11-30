#!/usr/bin/env python3
"""Crea un usuario usando las MISMAS funciones del servidor (mismo hash, misma
sal, mismo formato de archivo). No reimplementa nada: importa servidor.py.

Se usa cuando el panel de administración no está disponible, o para crear
cuentas desde la línea de órdenes.

Uso:
    python3 crear_usuario.py test1 1Botijo3NaLtaM@r [free|pro|admin] [correo] [nota]
"""
import importlib.util
import os
import re
import secrets
import sys
import time

RAIZ = os.path.dirname(os.path.abspath(__file__))


def cargar_servidor():
    """Importa servidor.py sin arrancar el servidor web."""
    spec = importlib.util.spec_from_file_location(
        "mds_servidor", os.path.join(RAIZ, "servidor.py"))
    mod = importlib.util.module_from_spec(spec)
    sys.argv = ["servidor.py", "0"]          # puerto 0 = no abrir nada
    try:
        spec.loader.exec_module(mod)
    except SystemExit:
        pass
    return mod


def main():
    if len(sys.argv) < 3:
        print(__doc__)
        return 1
    nombre = sys.argv[1].strip()
    clave = sys.argv[2]
    rol = (sys.argv[3].strip().lower() if len(sys.argv) > 3 else "free")
    email = (sys.argv[4].strip().lower() if len(sys.argv) > 4 else "")
    nota = (sys.argv[5].strip() if len(sys.argv) > 5 else "")

    s = cargar_servidor()

    if rol not in ("admin", "pro", "free"):
        print("Rol inválido: admin | pro | free")
        return 1
    if not nombre or not re.match(r"^[^@\s]*$", nombre):
        print("Usuario inválido (no puede llevar @)")
        return 1
    if len(clave) < 8:
        print("La clave necesita 8 caracteres o más")
        return 1
    if email and not re.match(r"^[^@\s]+@[^@\s]+\.[^@\s]+$", email):
        print("Correo inválido")
        return 1
    if s.usuario_por_nombre(nombre):
        print("Ese usuario ya existe")
        return 1
    if email and not s.email_libre(email):
        print("Ese email ya está registrado")
        return 1

    sal = secrets.token_hex(16)
    u = {"id": "u_" + secrets.token_hex(4), "usuario": nombre, "email": email,
         "sal": sal, "hash": s.hash_clave(clave, sal), "rol": rol,
         "estado": "activo", "creado": time.strftime("%Y-%m-%d %H:%M:%S"),
         "creado_ts": time.time(), "nota": nota,
         "pro_hasta": (time.time() + 365 * 86400) if rol == "pro" else None}
    lista = s.usuarios_leer()
    lista.append(u)
    s.usuarios_guardar(lista)

    print("Usuario creado: %s (%s)" % (nombre, rol))
    print("  id      : %s" % u["id"])
    print("  archivo : %s" % s.ARCHIVO_USUARIOS)
    print("  clave guardada como hash (nunca en texto plano)")
    return 0


if __name__ == "__main__":
    sys.exit(main())