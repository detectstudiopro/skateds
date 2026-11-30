"""Registro de actividad sin exponer secretos (JSONL).

Extraído de SkateDS 15.14.1 (`servidor.py`: uso_registrar, _resumen_texto,
_hash_texto, _SECRETOS).

Una línea por operación con todo lo que hace falta para investigar: quién,
cuándo, función, proveedor pedido y usado, modelo, duración, resultado
(ok/parcial/fallo/…), error, tokens y un RESUMEN AUDITABLE del prompt: su
hash SHA-256 (16 primeros caracteres) y sus primeros 240 caracteres con los
posibles secretos tapados.

El prompt entero **no** se guarda: no hace falta para investigar un abuso y
sería guardar documentos de usuarios sin motivo.
"""

import hashlib
import json
import time

SECRETOS = ("nvapi-", "sk-", "gsk_", "Bearer ", "Bearer  ", "api_key",
            "clave", "password", "contraseña", "token")


def hash_texto(t):
    return hashlib.sha256((t or "").encode("utf-8", "replace")).hexdigest()


def resumen_texto(t, tope=240):
    """Primeros caracteres del prompt, con cualquier cosa que parezca un
    secreto sustituida por «···»."""
    t = (t or "").strip()
    for s in SECRETOS:
        if s and s in t:
            i = t.index(s)
            t = t[:i] + "···" + t[min(len(t), i + 40):]
    return t[:tope]


class RegistroUso:
    """Registro JSONL por aplicación. La ruta la decide cada aplicación."""

    def __init__(self, ruta):
        self.ruta = ruta

    def registrar(self, proveedor, modelo, ok, error, prompt_len,
                  usuario="", usuario_id="", rol="", funcion="general",
                  tarea="", proveedor_pedido="", duracion=None, tokens=None,
                  resultado="", motivo="", prompt="", reintentos=0):
        if not resultado:
            resultado = "ok" if ok else "fallo"
        entrada = {
            "ts": time.strftime("%Y-%m-%d %H:%M:%S"),
            "epoch": round(time.time(), 3),
            "usuario": usuario or "", "usuario_id": usuario_id or "",
            "rol": rol or "", "funcion": funcion or "general",
            "tarea": tarea or "", "proveedor": proveedor or "",
            "proveedor_pedido": proveedor_pedido or "", "modelo": modelo or "",
            "ok": bool(ok), "resultado": resultado,
            "error": (error or "")[:300], "motivo": (motivo or "")[:200],
            "duracion_s": (round(float(duracion), 2) if duracion is not None
                           else None),
            "prompt_len": int(prompt_len or 0),
            "prompt_sha": (hash_texto(prompt)[:16] if prompt else ""),
            "prompt_resumen": (resumen_texto(prompt) if prompt else ""),
            "tokens": tokens or None,
            "reintentos": int(reintentos or 0),
        }
        try:
            with open(self.ruta, "a", encoding="utf-8") as f:
                f.write(json.dumps(entrada, ensure_ascii=False) + "\n")
        except Exception:
            # El registro es una mejora, no una dependencia del camino feliz.
            pass
        return entrada
