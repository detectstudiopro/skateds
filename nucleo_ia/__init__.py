"""NucleoIA — núcleo común de IA Universal (fuente maestra v0.1.0).

Sin dependencias externas, sin red, sin secretos: las credenciales y la
configuración de cada aplicación se inyectan desde esa aplicación.
"""

__version__ = "0.1.1"

from .pausas import GestorPausas, PAUSAS_DEFECTO, clasificar_http
from .orquestador import (TAREAS_CONTEXTO, puntuar, seleccionar,
                          estado_tarea, consolidar)
from .catalogo import capacidad, aplicar_disponibilidad, componer
from .registro import RegistroUso, resumen_texto, hash_texto
from .cuotas import Conteo
from .claves import AlmacenClaves

__all__ = [
    "__version__",
    "GestorPausas", "PAUSAS_DEFECTO", "clasificar_http",
    "TAREAS_CONTEXTO", "puntuar", "seleccionar", "estado_tarea",
    "consolidar",
    "capacidad", "aplicar_disponibilidad", "componer",
    "RegistroUso", "resumen_texto", "hash_texto",
    "Conteo", "AlmacenClaves",
]
