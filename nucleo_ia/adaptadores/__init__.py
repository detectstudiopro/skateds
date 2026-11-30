"""Adaptadores de proveedores del núcleo IA.

- `base`         interfaz común (todo adaptador habla este idioma).
- `openai_compat` API compatible con OpenAI (`/v1/chat/completions`):
                  Groq, Vireonix, NVIDIA, FreeLLMAPI, etc.
- `opencode_cli`  cliente CLI de OpenCode — componente **opcional de
                  desarrollo**; NO forma parte del funcionamiento por defecto
                  de producción de ninguna aplicación.

Ningún adaptador guarda credenciales: la clave llega en cada construcción,
leída por la aplicación de su propio almacén.
"""

from .base import Adaptador, Resultado
from .openai_compat import OpenAICompat, UA_NAVEGADOR
from .opencode_cli import OpenCodeCLI

__all__ = ["Adaptador", "Resultado", "OpenAICompat", "UA_NAVEGADOR",
           "OpenCodeCLI"]
