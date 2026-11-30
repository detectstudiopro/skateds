"""Interfaz de integración común de adaptadores.

Un adaptador = un proveedor o familia de proveedores. El contrato:

- `modelos()`   → lista de candidatos en formato de catálogo (puede estar
                  vacío: los proveedores sin descubrimiento lo usan).
- `generar()`   → `Resultado` SIEMPRE, nunca excepción hacia arriba: el error
                  ya viene clasificado (clase/motivo) para que el gestor de
                  pausas y el orquestador decidan.

Formato de candidato de catálogo (mínimo común, el que ya usan SkateDS y
LibraryDS):
    {"fuente", "id", "modelo", "proveedor", "nombre", "gratuito",
     "estado", "habilitado", "contexto", "salida", "disponible", "motivo"}
"""

from dataclasses import dataclass, field
from typing import List, Optional


@dataclass
class Resultado:
    ok: bool
    texto: str = ""
    modelo: str = ""
    proveedor: str = ""
    error: str = ""
    clase: str = ""            # auth/cuota/modelo/servidor/red/peticion/limite
    motivo: str = ""
    duracion: Optional[float] = None
    tokens: Optional[int] = None
    codigo_http: Optional[int] = None
    reintentos: int = 0
    extra: dict = field(default_factory=dict)


class Adaptador:
    """Clase base de los adaptadores."""

    nombre = "adaptador"

    def modelos(self) -> List[dict]:
        """Descubrimiento de modelos (opcional)."""
        return []

    def generar(self, modelo, prompt, *, system=None, temperatura=None,
                max_tokens=None, timeout=25) -> Resultado:
        raise NotImplementedError

    def comprobar(self, timeout=10) -> Resultado:
        """Prueba barata de credencial/disponibilidad (por defecto: un
        modelo pequeño o el descubrimiento)."""
        return Resultado(ok=False, proveedor=self.nombre,
                         clase="peticion",
                         motivo="el adaptador no define comprobar()")
