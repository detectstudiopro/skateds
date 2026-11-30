"""Adaptador CLI de OpenCode — componente OPCIONAL, no de producción.

Estado deliberado (estrategia acordada): **no se da por hecho que OpenCode
forme parte del funcionamiento de producción de cada aplicación.** Este
adaptador existe para reutilizar el mismo código de llamada allí donde
OpenCode sí se use (hoy: SkateDS lo usa como fuente más del orquestador;
LibraryDS, no).

Fiel al camino ya probado de SkateDS 15.14.1:
- Ejecución **sin shell** (`subprocess` directo, lista de argumentos).
- `opencode api POST /api/experimental/generate -d {…}` → `{"data":{"text":…}}`.
- Timeout corto; el fallo vuelve clasificado, nunca como excepción.
"""

import json
import subprocess
import time

from ..pausas import clasificar_http
from .base import Adaptador, Resultado


class OpenCodeCLI(Adaptador):
    nombre = "opencode"

    def __init__(self, binario="opencode", timeout=25):
        self.binario = binario
        self.timeout = timeout

    def generar(self, modelo, prompt, *, system=None, temperatura=None,
                max_tokens=None, timeout=None) -> Resultado:
        # OpenCode recibe el system como parte del prompt en su formato
        # actual de generate; se concatena sin inventar campos nuevos.
        texto_prompt = str(prompt or "")
        if system:
            texto_prompt = str(system).rstrip() + "\n\n" + texto_prompt
        argos = {"prompt": texto_prompt,
                 "model": {"id": str(modelo or ""), "providerID": self.nombre}}
        inicio = time.time()
        try:
            proc = subprocess.run(
                [self.binario, "api", "POST", "/api/experimental/generate",
                 "-d", json.dumps(argos, ensure_ascii=False)],
                capture_output=True, text=True,
                timeout=timeout or self.timeout, check=False)
        except subprocess.TimeoutExpired:
            return Resultado(ok=False, modelo=modelo, proveedor=self.nombre,
                             clase="red",
                             motivo="timeout del cliente de OpenCode",
                             duracion=round(time.time() - inicio, 3))
        except FileNotFoundError:
            return Resultado(ok=False, modelo=modelo, proveedor=self.nombre,
                             clase="servidor",
                             motivo="no hay cliente de OpenCode")
        except Exception as e:
            clase, motivo = clasificar_http(0, str(e))
            return Resultado(ok=False, modelo=modelo, proveedor=self.nombre,
                             error=str(e)[:300], clase=clase, motivo=motivo,
                             duracion=round(time.time() - inicio, 3))
        duracion = round(time.time() - inicio, 3)
        salida = (proc.stdout or "").strip()
        if proc.returncode == 0 and salida:
            try:
                datos = json.loads(salida)
                texto = datos.get("data", {}).get("text") or ""
                if texto:
                    return Resultado(ok=True, texto=texto, modelo=modelo,
                                     proveedor=self.nombre,
                                     duracion=duracion)
            except Exception:
                pass
        err = (proc.stderr or salida or "").strip()
        # Un 502 con rate_limit de OpenCode llega por stderr: clasificarlo.
        codigo = proc.returncode
        clase, motivo = clasificar_http(500 if codigo else 0, err[:200])
        if "rate_limit" in err:
            clase, motivo = "cuota", "cuota gratuita de OpenCode agotada"
        return Resultado(ok=False, modelo=modelo, proveedor=self.nombre,
                         error=err[:300], clase=clase, motivo=motivo,
                         duracion=duracion, codigo_http=codigo)
