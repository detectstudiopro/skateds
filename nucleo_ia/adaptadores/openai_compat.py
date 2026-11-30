"""Adaptador para API compatible con OpenAI (`/v1/chat/completions`).

Sirve para Groq, Vireonix, NVIDIA, FreeLLMAPI y cualquier gateway con la misma
forma. Detalles de comportamiento que se conservan de las integraciones ya
probadas en SkateDS y LibraryDS:

- **User-Agent de navegador por defecto** (`UA_NAVEGADOR`): la API de Groq
  rechaza el User-Agent por defecto de Python (error 403 de Cloudflare) —
  comportamiento verificado en `LibraryDS/backend/correccion_ia.py`. Los
  proveedores que no lo necesitan pueden recibir `user_agent=None`.
- Timeout corto y un solo intento por defecto: la llamada nunca se cuelga
  (los reintentos los decide el orquestador de la app).
- La respuesta se clasifica con `clasificar_http` del núcleo: el error llega
  como `Resultado` con `clase`/`motivo`, nunca como excepción.

El transporte es inyectable (`transporte`) para probar sin red; por defecto
usa `urllib.request` de la biblioteca estándar.
"""

import json
import time
import urllib.error
import urllib.request

from ..pausas import clasificar_http
from .base import Adaptador, Resultado

UA_NAVEGADOR = ("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
                "AppleWebKit/537.36 (KHTML, like Gecko) "
                "Chrome/120.0 Safari/537.36")


def _transporte_defecto(url, datos, cabeceras, timeout):
    """(codigo, cuerpo_dict_o_texto). Errores HTTP devuelven su código."""
    req = urllib.request.Request(url, data=datos, headers=cabeceras,
                                 method="POST")
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            cuerpo = resp.read().decode("utf-8", "replace")
            return resp.status, cuerpo
    except urllib.error.HTTPError as e:
        try:
            cuerpo = e.read().decode("utf-8", "replace")
        except Exception:
            cuerpo = ""
        return e.code, cuerpo
    except Exception as e:                      # red, DNS, timeout…
        raise ConnectionError(str(e)) from e


class OpenAICompat(Adaptador):
    """POST /v1/chat/completions con forma de respuesta OpenAI.

    Parámetros:
      nombre        identificador corto («groq», «vireonix», «freellmapi»…)
      url_chat      URL completa de generación
      clave         clave del proveedor o None (Vireonix no lleva)
      modelo        modelo por defecto cuando el llamante no fija modelo
      user_agent    cabecera UA (None = sin UA; por defecto, navegador)
      transporte    callable(url, bytes, cabeceras, timeout) → (código, texto)
    """

    def __init__(self, nombre, url_chat, clave=None, modelo=None,
                 user_agent=UA_NAVEGADOR, transporte=None):
        self.nombre = str(nombre)
        self.url_chat = str(url_chat)
        self.clave = clave or None
        self.modelo = modelo
        self.user_agent = user_agent
        self.transporte = transporte or _transporte_defecto

    def generar(self, modelo, prompt, *, system=None, temperatura=None,
                max_tokens=None, timeout=25) -> Resultado:
        modelo = modelo or self.modelo or ""
        mensajes = []
        if system:
            mensajes.append({"role": "system", "content": str(system)})
        mensajes.append({"role": "user", "content": str(prompt or "")})
        cuerpo = {"model": modelo, "messages": mensajes}
        if temperatura is not None:
            cuerpo["temperature"] = temperatura
        if max_tokens is not None:
            cuerpo["max_tokens"] = int(max_tokens)
        cabeceras = {"Content-Type": "application/json",
                     "Accept": "application/json"}
        if self.clave:
            cabeceras["Authorization"] = "Bearer " + self.clave
        if self.user_agent:
            cabeceras["User-Agent"] = self.user_agent
        datos = json.dumps(cuerpo, ensure_ascii=False).encode("utf-8")
        inicio = time.time()
        try:
            codigo, texto = self.transporte(self.url_chat, datos, cabeceras,
                                            timeout)
        except Exception as e:
            clase, motivo = clasificar_http(0, str(e))
            return Resultado(ok=False, modelo=modelo, proveedor=self.nombre,
                             error=str(e)[:300], clase=clase, motivo=motivo,
                             duracion=round(time.time() - inicio, 3))
        duracion = round(time.time() - inicio, 3)
        try:
            datos_resp = json.loads(texto) if isinstance(texto, str) else texto
        except Exception:
            datos_resp = None
        try:
            codigo = int(codigo)
        except (TypeError, ValueError):
            codigo = 0
        if codigo != 200 or not isinstance(datos_resp, dict):
            clase, motivo = clasificar_http(
                codigo, (datos_resp or {}).get("error", {}).get("message", "")
                if isinstance(datos_resp, dict) else str(texto or ""))
            if not isinstance(datos_resp, dict) or codigo == 200:
                clase, motivo = clasificar_http(codigo, "respuesta ilegible")
            return Resultado(ok=False, modelo=modelo, proveedor=self.nombre,
                             error=str(texto or "")[:300], clase=clase,
                             motivo=motivo, duracion=duracion,
                             codigo_http=codigo)
        # Éxito: extraer texto y tokens sin inventar (si no vienen, None).
        texto_salida = ""
        try:
            texto_salida = datos_resp["choices"][0]["message"]["content"] or ""
        except (KeyError, IndexError, TypeError):
            pass
        tokens = None
        try:
            tokens = int(datos_resp.get("usage", {}).get("total_tokens"))
        except (TypeError, ValueError, AttributeError):
            tokens = None
        if not texto_salida:
            return Resultado(ok=False, modelo=modelo, proveedor=self.nombre,
                             clase="modelo",
                             motivo="respuesta sin contenido de texto",
                             duracion=duracion, codigo_http=codigo,
                             tokens=tokens)
        return Resultado(ok=True, texto=texto_salida, modelo=modelo,
                         proveedor=self.nombre, duracion=duracion,
                         tokens=tokens, codigo_http=codigo)
