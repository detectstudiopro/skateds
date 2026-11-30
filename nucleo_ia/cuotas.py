"""Cuotas de uso por ventana (minuto / hora / día) por identificador.

Extraído de SkateDS 15.14.1 (`servidor.py`: ia_limite_comprobar /
ia_limite_anotar), con el reloj inyectable para poder probarlo.

Los topes los define cada aplicación (aquí llegan como dict); 0 o ausente =
sin tope en esa ventana. El detalle devuelto lleva el número concreto
(«8/10 en 1 min») para poder registrarlo y para que el mensaje no sea un «no»
sin más.
"""

import threading
import time

VENTANAS = ((60, "min", "1 min"), (3600, "hora", "1 h"),
            (86400, "día", "24 h"))


class Conteo:
    """Contadores en memoria por usuario (o por lo que la app use de clave)."""

    def __init__(self, reloj=None):
        self._reloj = reloj or time.time
        self._conteos = {}
        self._lock = threading.Lock()

    def comprobar(self, uid, topes):
        """(ok, codigo, detalle). `topes`: {"min": n, "hora": n, "día": n}."""
        topes = topes or {}
        ahora = self._reloj()
        with self._lock:
            lista = self._conteos.get(uid) or []
        lista = [t for t in lista if ahora - t < 86400]
        for segundos, clave, texto in VENTANAS:
            tope = int(topes.get(clave, 0) or 0)
            if tope <= 0:
                continue
            n = sum(1 for t in lista if ahora - t < segundos)
            if n >= tope:
                return False, "limite", "%d/%d en %s" % (n, tope, texto)
        return True, "", ""

    def anotar(self, uid):
        with self._lock:
            self._conteos.setdefault(uid, []).append(self._reloj())

    def limpiar(self):
        """Descarta registros de más de 24 h (llamar de vez en cuando)."""
        ahora = self._reloj()
        with self._lock:
            for uid in list(self._conteos):
                self._conteos[uid] = [t for t in self._conteos[uid]
                                      if ahora - t < 86400]
                if not self._conteos[uid]:
                    del self._conteos[uid]
