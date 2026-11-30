"""Pausas y cortacircuitos por fuente (fallback automático).

Extraído de SkateDS 15.14.1 (`servidor.py`) conservando la semántica
verificada en producción:

- Los errores se **clasifican** por su señal real (HTTP/exception), sin inventar.
- Una fuente que falla se **pausa** según la clase del fallo y la pausa caduca
  sola; el orquestador la salta mientras tanto.
- Si la fuente ya estaba pausada por el MISMO clase+motivo, no se re-arma el
  reloj (evita el aviso repetitivo que alarga la pausa indefinidamente).
- Para cuotas, `Retry-After` manda (segundos, estándar HTTP).
- El estado persistente guarda SOLO campos operativos (0600), nunca credenciales
  ni texto crudo de proveedores; un JSON corrupto se descarta al cargar.

Todo lo configurable entra por parámetros: este módulo no lee la configuración
de ninguna aplicación.
"""

import json
import math
import os
import time

PAUSAS_DEFECTO = {"auth": 600, "cuota": 60, "modelo": 120,
                  "servidor": 90, "red": 90}

# Campos que se pueden persistir. `detalle` NO se guarda: es texto crudo del
# proveedor y no hace falta para el cortacircuito. Tampoco credenciales.
CAMPOS_PERSISTIDOS = ("pausa_hasta", "clase", "motivo", "retry_after",
                      "ultimo_ok", "ultima_comprobacion")


def clasificar_http(codigo, detalle=""):
    """(clase, motivo_corto) desde el código HTTP. Sin inventar nada."""
    try:
        codigo = int(codigo or 0)
    except (TypeError, ValueError):
        codigo = 0
    if codigo in (401, 403):
        return "auth", "la credencial fue rechazada (HTTP %d)" % codigo
    if codigo == 429:
        return "cuota", "límite de uso alcanzado (HTTP 429)"
    if codigo in (404, 410):
        return "modelo", "el modelo no existe o fue retirado (HTTP %d)" % codigo
    if codigo >= 500:
        return "servidor", "el proveedor responde con error (HTTP %d)" % codigo
    if codigo >= 400:
        return "peticion", "petición rechazada (HTTP %d)" % codigo
    return "red", (detalle or "error de conexión")[:200]


def _limpio(valor):
    """Devuelve sólo lo operativo y con tipos sanos; si no, None."""
    if not isinstance(valor, dict):
        return None
    fuente = valor.get("fuente")
    if not isinstance(fuente, str) or not fuente:
        return None
    try:
        pausa_hasta = float(valor.get("pausa_hasta") or 0.0)
    except (TypeError, ValueError):
        pausa_hasta = 0.0
    try:
        retry_after = (float(valor["retry_after"])
                       if valor.get("retry_after") is not None else None)
    except (TypeError, ValueError):
        retry_after = None
    clase = str(valor.get("clase") or "")[:40]
    motivo = str(valor.get("motivo") or "")[:200]
    limpio = {"fuente": fuente, "pausa_hasta": pausa_hasta,
              "clase": clase, "motivo": motivo, "retry_after": retry_after}
    for campo in ("ultimo_ok", "ultima_comprobacion"):
        try:
            limpio[campo] = float(valor.get(campo) or 0.0)
        except (TypeError, ValueError):
            limpio[campo] = 0.0
    return limpio


class GestorPausas:
    """Cortacircuitos por fuente, con persistencia opcional.

    Parámetros:
      ruta_estado   fichero JSON operativo (0600). None = solo memoria.
      pausas_extra  callable → dict de pausas configuradas por la app
                    (se fusiona sobre PAUSAS_DEFECTO con el mismo recorte
                    5..86400 s del original; claves desconocidas se ignoran).
      reloj         callable → epoch (para pruebas).
      estado        dict APORTADO por la aplicación para usarlo como
                    almacén: así su propio dict (p. ej.
                    `IA_FUENTES_ESTADO` de SkateDS) sigue siendo el MISMO
                    objeto que consultan y mutan el resto del código de
                    esa app (lecturas directas, `pop`, escrituras). Si se
                    omite, el gestor crea el suyo propio.
    """

    def __init__(self, ruta_estado=None, pausas_extra=None, reloj=None,
                 estado=None):
        self.ruta = ruta_estado
        self._pausas_extra = pausas_extra or (lambda: {})
        self._reloj = reloj or time.time
        self._estado = estado if isinstance(estado, dict) else {}

    # ── configuración ────────────────────────────────────────────────
    def _pausas(self):
        pausas = dict(PAUSAS_DEFECTO)
        try:
            extra = self._pausas_extra() or {}
        except Exception:
            extra = {}
        for k, v in (extra or {}).items():
            if k in pausas:
                try:
                    pausas[k] = max(5, min(86400, int(v)))
                except (TypeError, ValueError):
                    pass
        return pausas

    # ── persistencia ─────────────────────────────────────────────────
    def cargar(self):
        """Recupera cortacircuitos al arrancar. JSON ilegible → descartado."""
        self._estado.clear()
        if not self.ruta:
            return self._estado
        try:
            with open(self.ruta, "r", encoding="utf-8") as f:
                datos = json.load(f)
        except Exception:
            return self._estado
        if not isinstance(datos, dict) or not isinstance(datos.get("fuentes"),
                                                          dict):
            return self._estado
        ahora = self._reloj()
        for fuente, valor in datos["fuentes"].items():
            limpio = _limpio(dict(valor or {}, fuente=fuente))
            if not limpio:
                continue
            if limpio["pausa_hasta"] <= ahora:
                continue
            self._estado[fuente] = limpio
        return self._estado

    def guardar(self):
        """Guarda estado operativo, nunca credenciales, con permisos 0600."""
        if not self.ruta:
            return
        ahora = self._reloj()
        fuentes = {}
        for fuente, valor in self._estado.items():
            limpio = _limpio(dict(valor or {}, fuente=fuente))
            if not limpio:
                continue
            if limpio["pausa_hasta"] <= ahora:
                continue
            fuentes[fuente] = {k: limpio[k] for k in CAMPOS_PERSISTIDOS}
        try:
            tmp = self.ruta + ".tmp"
            with open(tmp, "w", encoding="utf-8") as f:
                json.dump({"versión": 1, "guardado": ahora, "fuentes": fuentes},
                          f, ensure_ascii=False, indent=1)
            try:
                os.chmod(tmp, 0o600)
            except OSError:
                pass
            os.replace(tmp, self.ruta)
            try:
                os.chmod(self.ruta, 0o600)
            except OSError:
                pass
        except Exception:
            # El estado persistente es una mejora, no una dependencia.
            pass

    # ── consulta ─────────────────────────────────────────────────────
    def estado(self, fuente):
        """Copia del estado de una fuente (o estado limpio si nunca falló)."""
        datos = self._estado.get(fuente) or {}
        ahora = self._reloj()
        return {"fuente": fuente,
                "pausada": bool(datos.get("pausa_hasta", 0) > ahora),
                "pausa_restante": max(0, int(datos.get("pausa_hasta", 0)
                                              - ahora)),
                "clase": datos.get("clase") or "",
                "motivo": datos.get("motivo") or "",
                "detalle": datos.get("detalle") or "",
                "retry_after": datos.get("retry_after"),
                "ultimo_ok": datos.get("ultimo_ok"),
                "ultima_comprobacion": datos.get("ultima_comprobacion")}

    def fuente_caida(self, fuente):
        """(caída?, motivo para el catálogo) — la pausa caduca sola."""
        datos = self._estado.get(fuente)
        if not datos:
            return False, ""
        if datos.get("pausa_hasta", 0) > self._reloj():
            return True, datos.get("motivo") or "en pausa por un fallo reciente"
        return False, ""

    # ── anotaciones ──────────────────────────────────────────────────
    def anotar_fallo(self, fuente, clase, motivo, retry_after=None,
                     detalle=""):
        """Apunta un fallo clasificado y pone la pausa que toque.

        Si la fuente ya estaba pausada por la MISMA clase y motivo, no se
        re-arma el reloj (la pausa que corre es la de la primera vez).
        Sólo un motivo NUEVO re-arma.
        """
        ahora = self._reloj()
        pausas = self._pausas()
        try:
            retry_after = float(retry_after) if retry_after else None
        except (TypeError, ValueError):
            retry_after = None
        # Retry-After manda para cuotas (segundos, como manda el estándar).
        if clase == "cuota" and retry_after:
            pausa = max(5, min(86400, retry_after))
        else:
            pausa = pausas.get(clase, 60)
        previo = self._estado.get(fuente) or {}
        misma = (previo.get("clase") == clase and previo.get("motivo") == motivo
                 and previo.get("pausa_hasta", 0) > ahora)
        datos = {"pausa_hasta": ahora + pausa if not misma
                 else previo.get("pausa_hasta"),
                 "clase": clase, "motivo": motivo,
                 "detalle": str(detalle or "")[:300],
                 "retry_after": retry_after,
                 "ultimo_ok": previo.get("ultimo_ok"),
                 "ultima_comprobacion": ahora,
                 "aviso_dado": bool(misma)}
        self._estado[fuente] = datos
        self.guardar()
        return bool(misma)

    def anotar_ok(self, fuente, latencia=None):
        """Éxito: la fuente queda limpia y con su fecha de último acierto."""
        self._estado[fuente] = {"pausa_hasta": 0.0, "clase": "",
                                "motivo": "", "detalle": "",
                                "retry_after": None,
                                "ultimo_ok": self._reloj(),
                                "ultima_comprobacion": self._reloj(),
                                "aviso_dado": False,
                                "latencia_ultimo_ok": None}
        # Latencia REAL de esta llamada. Si algo no es número, se deja null.
        try:
            if latencia is not None:
                valor = round(float(latencia), 3)
                if math.isfinite(valor) and valor >= 0:
                    self._estado[fuente]["latencia_ultimo_ok"] = valor
        except (TypeError, ValueError):
            pass
        self.guardar()

    def latencia(self, fuente):
        """Latencia medida del último éxito (None si desconocida)."""
        return (self._estado.get(fuente) or {}).get("latencia_ultimo_ok")
