"""Administración del FreeLLMAPI propio de SkateDS (v15.16.0).

SkateDS habla con SU router local (el que arranca `flm_arranque.py` en
`127.0.0.1:31415`) por la API de administración que el propio FreeLLMAPI
expone. Nada está simulado:

    POST /api/auth/login {email, password}   → token de sesión
    GET  /api/keys/providers                 → proveedores y sus claves
    POST /api/keys        {platform, key…}   → alta de credencial
    PATCH /api/keys/:id   {enabled, key…}    → edición
    DELETE /api/keys/custom/:id              → baja
    GET  /api/models                          → catálogo gestionado
    POST /api/models                          → alta manual de modelo
    PATCH /api/models/:id {enabled…}         → activar/desactivar
    POST /api/models/:id/test                 → prueba real del modelo
    DELETE /api/models/:id                    → baja

Reglas de seguridad de este módulo:

- Las credenciales de administración viven en `datos/flm_admin.json`
  (0600, dentro de SkateDS) y **nunca** salen por HTTP ni en registros.
- El token de sesión se guarda sólo en memoria y caduca; no se persiste.
- Las API Keys de los proveedores **nunca** viajan de vuelta al navegador:
  sólo se devuelven metadatos (plataforma, etiqueta, activa, nº de modelos).
- Todo error se devuelve como `{"ok": False, "error": "..."}`: la gestión
  nunca interrumpe el funcionamiento normal de SkateDS.
"""

import json
import os
import time
import datetime
import urllib.error
import urllib.request

UA = "SkateDS-FLM-Admin/1.0"
TIMEOUT = 20
TOKEN_TTL = 3600            # el token se renueva como mucho cada hora


def _d(nombre):
    base = os.environ.get("MDS_DATOS")
    if not base:
        base = os.path.join(os.path.dirname(os.path.abspath(__file__)), "datos")
    return os.path.join(base, nombre)


RUTA_CREDENCIALES = _d("flm_admin.json")


def _ssl():
    import ssl
    return ssl.create_default_context()


class AdminFLM:
    """Cliente de la API de administración del router propio."""

    def __init__(self, base=None):
        # La base sale de la configuración de SkateDS (`ia.freellmapi_url`),
        # que es la que usa la app: así se administra EL router propio.
        self.base = base or self._base_de_config()

    # -- configuración ------------------------------------------------------
    @staticmethod
    def _base_de_config():
        try:
            cfg = json.load(open(_d("config.json"), encoding="utf-8"))
            url = ((cfg.get("ia") or {}).get("freellmapi_url") or "").strip()
        except Exception:
            url = ""
        if not url:
            url = "http://127.0.0.1:31415/v1/chat/completions"
        raiz = url.split("/v1/")[0]
        return raiz.rstrip("/")

    def _token_guardado(self):
        try:
            with open(RUTA_CREDENCIALES, "r", encoding="utf-8") as f:
                d = json.load(f)
            self._endurecer_permisos()
            return (d.get("email") or "", d.get("password") or "")
        except Exception:
            return ("", "")

    def _endurecer_permisos(self):
        """Si el fichero quedó con permisos abiertos, se cierra a 0600.

        El fichero se escribe siempre con 0600, pero si alguna vez se creó
        por otro camino (copia, restauración, umask), conviene corregirlo al
        usarlo en vez de dejar la contraseña legible por cualquiera.
        """
        try:
            if os.path.exists(RUTA_CREDENCIALES):
                modo = os.stat(RUTA_CREDENCIALES).st_mode & 0o777
                if modo != 0o600:
                    os.chmod(RUTA_CREDENCIALES, 0o600)
        except OSError:
            pass

    def credenciales_guardadas(self):
        """¿Hay credenciales de administración configuradas? (sin valores)"""
        email, clave = self._token_guardado()
        return {"configurado": bool(email and clave),
                "email": email or "",
                "ruta": RUTA_CREDENCIALES}

    def credenciales_guardar(self, email, password):
        """Guarda email y contraseña de administración en 0600.

        El fichero se escribe atómico y con permisos restrictivos; la
        contraseña NO se registra en ningún sitio.
        """
        email = str(email or "").strip()
        password = str(password or "")
        if not email or not password:
            return {"ok": False, "error": "faltan el usuario o la contraseña"}
        if len(password) < 8:
            return {"ok": False,
                    "error": "la contraseña necesita 8+ caracteres"}
        ruta = RUTA_CREDENCIALES
        tmp = ruta + ".tmp"
        with open(tmp, "w", encoding="utf-8") as f:
            json.dump({"email": email, "password": password}, f,
                      ensure_ascii=False, indent=1)
        try:
            os.chmod(tmp, 0o600)
        except OSError:
            pass
        os.replace(tmp, ruta)
        try:
            os.chmod(ruta, 0o600)
        except OSError:
            pass
        return {"ok": True, "email": email}

    # -- HTTP ---------------------------------------------------------------
    def _pedir(self, metodo, ruta, cuerpo=None, token=None, timeout=TIMEOUT):
        cab = {"Accept": "application/json", "User-Agent": UA}
        datos = None
        if cuerpo is not None:
            datos = json.dumps(cuerpo, ensure_ascii=False).encode("utf-8")
            cab["Content-Type"] = "application/json"
        if token:
            cab["Authorization"] = "Bearer " + token
        req = urllib.request.Request(self.base + ruta, data=datos,
                                     headers=cab, method=metodo)
        try:
            with urllib.request.urlopen(req, timeout=timeout,
                                        context=_ssl()) as r:
                bruto = r.read().decode("utf-8", "replace")
                return r.status, (json.loads(bruto) if bruto.strip() else {})
        except urllib.error.HTTPError as e:
            try:
                bruto = e.read().decode("utf-8", "replace")
                datos_err = json.loads(bruto) if bruto.strip() else {}
            except Exception:
                datos_err = {}
            mensaje = ((datos_err.get("error") or {}).get("message")
                       if isinstance(datos_err.get("error"), dict)
                       else datos_err.get("error")) or ""
            return e.code, {"error": mensaje or ("HTTP %d" % e.code)}
        except Exception as e:
            return 0, {"error": "el router no responde (%s)" % str(e)[:120]}

    def _token(self):
        """Token de sesión vigente (se renueva si hace falta)."""
        ahora = time.time()
        tok = getattr(self, "_tok", None)
        if tok and self._tok_ts and ahora - self._tok_ts < TOKEN_TTL:
            return tok
        email, clave = self._token_guardado()
        if not email or not clave:
            return None
        cod, datos = self._pedir("POST", "/api/auth/login",
                                 {"email": email, "password": clave})
        if cod == 200 and datos.get("token"):
            self._tok = datos["token"]
            self._tok_ts = ahora
            return self._tok
        self._tok = None
        return None

    # -- operaciones --------------------------------------------------------
    def estado(self):
        """Estado del router y de la configuración de administración."""
        cred = self.credenciales_guardadas()
        tok = self._token()
        # La conectividad se comprueba con la API de administración real
        # (proveedores + modelos gestionados), no con una ruta supuesta.
        provs = self.proveedores()
        mods = self.modelos()
        return {"ok": bool(provs.get("ok")),
                "router": self.base,
                "proveedores": len(provs.get("proveedores") or []),
                "modelos": len(mods.get("modelos") or []),
                "admin_configurado": cred["configurado"],
                "admin_conectado": bool(tok),
                "email": cred["email"]}

    def proveedores(self):
        tok = self._token()
        if not tok:
            return {"ok": False,
                    "error": "faltan las credenciales de administración "
                             "(configúralas en «Gestión de IA»)"}
        cod, datos = self._pedir("GET", "/api/keys/providers", token=tok)
        if cod != 200:
            return {"ok": False, "error": datos.get("error", "error")}
        provs = datos.get("providers") if isinstance(datos, dict) else datos
        return {"ok": True, "proveedores": provs or []}

    def alta_clave(self, platform, key, label=""):
        tok = self._token()
        if not tok:
            return {"ok": False, "error": "sin credenciales de administración"}
        platform = str(platform or "").strip()
        if not platform:
            return {"ok": False, "error": "falta la plataforma"}
        cuerpo = {"platform": platform}
        if str(key or "").strip():
            cuerpo["key"] = str(key).strip()
        if label:
            cuerpo["label"] = str(label)[:80]
        cod, datos = self._pedir("POST", "/api/keys", cuerpo, token=tok)
        if cod not in (200, 201):
            return {"ok": False,
                    "error": datos.get("error", "no se pudo guardar")}
        return {"ok": True, "plataforma": platform}

    def editar_clave(self, kid, **campos):
        tok = self._token()
        if not tok:
            return {"ok": False, "error": "sin credenciales de administración"}
        permitidos = ("enabled", "label", "key", "modelScope", "proxyUrl")
        cuerpo = {k: v for k, v in campos.items() if k in permitidos}
        cod, datos = self._pedir("PATCH", "/api/keys/%s" % kid, cuerpo,
                                 token=tok)
        if cod != 200:
            return {"ok": False, "error": datos.get("error", "no se pudo")}
        return {"ok": True, "id": kid}

    def baja_clave(self, kid):
        tok = self._token()
        if not tok:
            return {"ok": False, "error": "sin credenciales de administración"}
        cod, datos = self._pedir("DELETE", "/api/keys/custom/%s" % kid,
                                 token=tok)
        if cod not in (200, 204):
            return {"ok": False, "error": datos.get("error", "no se pudo")}
        return {"ok": True, "id": kid}

    def modelos(self, plataforma=None):
        tok = self._token()
        if not tok:
            return {"ok": False,
                    "error": "sin credenciales de administración"}
        cod, datos = self._pedir("GET", "/api/models", token=tok)
        if cod != 200:
            return {"ok": False, "error": datos.get("error", "error")}
        ms = datos.get("models") if isinstance(datos, dict) else datos
        ms = ms or []
        if plataforma:
            ms = [m for m in ms if m.get("platform") == plataforma]
        # Nunca se devuelve material de credenciales: sólo metadatos.
        limpios = [{"id": m.get("id"), "platform": m.get("platform"),
                    "modelId": m.get("modelId"),
                    "displayName": m.get("displayName"),
                    "enabled": m.get("enabled"),
                    "contextWindow": m.get("contextWindow"),
                    "supportsVision": m.get("supportsVision"),
                    "supportsTools": m.get("supportsTools"),
                    "priority": m.get("priority"),
                    "source": m.get("source")}
                   for m in ms]
        return {"ok": True, "modelos": limpios}

    def alta_modelo(self, platform, model_id, display_name="", **extra):
        tok = self._token()
        if not tok:
            return {"ok": False, "error": "sin credenciales de administración"}
        cuerpo = {"platform": str(platform or "").strip(),
                  "modelId": str(model_id or "").strip()}
        if display_name:
            cuerpo["displayName"] = str(display_name)[:120]
        for k in ("contextWindow", "supportsVision", "supportsTools",
                  "priority", "enabled"):
            if k in extra:
                cuerpo[k] = extra[k]
        cod, datos = self._pedir("POST", "/api/models", cuerpo, token=tok)
        if cod not in (200, 201):
            return {"ok": False, "error": datos.get("error", "no se pudo")}
        return {"ok": True, "modelo": cuerpo["modelId"]}

    def editar_modelo(self, mid, **campos):
        tok = self._token()
        if not tok:
            return {"ok": False, "error": "sin credenciales de administración"}
        permitidos = ("enabled", "priority", "displayName", "contextWindow",
                      "supportsVision", "supportsTools")
        cuerpo = {k: v for k, v in campos.items() if k in permitidos}
        cod, datos = self._pedir("PATCH", "/api/models/%s" % mid, cuerpo,
                                 token=tok)
        if cod != 200:
            return {"ok": False, "error": datos.get("error", "no se pudo")}
        return {"ok": True, "id": mid}

    def probar_modelo(self, mid):
        """Prueba REAL de un modelo (la ejecuta el propio router).

        El veredicto lo da el ROUTER, no el HTTP: contesta 200 incluso cuando
        la prueba del modelo falla (sin clave, cuota, modelo caído…) y en el
        cuerpo viene `success: false` con el motivo. Contar el 200 como
        acertado hacía que «PROBAR TODOS» informara de cientos de modelos
        «correctos» que en realidad no pueden servir una respuesta.
        """
        tok = self._token()
        if not tok:
            return {"ok": False, "error": "sin credenciales de administración"}
        cod, datos = self._pedir("POST", "/api/models/%s/test" % mid, {},
                                 token=tok, timeout=90)
        if cod != 200:
            return {"ok": False, "error": datos.get("error", "falló la prueba"),
                    "resultado": datos}
        if datos.get("success") is False:
            return {"ok": False,
                    "error": (datos.get("error")
                              or "el router no pudo probar el modelo"),
                    "resultado": datos}
        return {"ok": True, "resultado": datos}

    def baja_modelo(self, mid):
        tok = self._token()
        if not tok:
            return {"ok": False, "error": "sin credenciales de administración"}
        cod, datos = self._pedir("DELETE", "/api/models/%s" % mid, token=tok)
        if cod not in (200, 204):
            return {"ok": False, "error": datos.get("error", "no se pudo")}
        return {"ok": True, "id": mid}

    def catalogo(self):
        """Catálogo que ve SkateDS (`GET /v1/models` con la clave unificada).

        La petición LLEVA la clave unificada: sin ella el router responde
        401 y el panel diría «sin catálogo» teniéndolo. Antes se leía el
        token solo para informar, pero no se enviaba.
        """
        try:
            with open(_d("freellmapi.token"), "r", encoding="utf-8") as f:
                tok = f.read().strip()
        except Exception:
            tok = ""
        cod, datos = self._pedir("GET", "/v1/models", token=tok)
        return {"ok": cod == 200, "modelos": (datos.get("data") or [])
                if isinstance(datos, dict) else [], "autenticado": bool(tok)}

    # ------------------------------------------------------------------
    # Estado REAL de proveedores y claves (v15.18.1)
    #
    # El router mantiene, para cada clave, una salud COMPROBADA: status,
    # última comprobación, última vez que funcionó y el motivo del fallo.
    # Nada de esto es deducido: «hay clave guardada» ya no basta para
    # pintar un proveedor como válido. Solo se leen metadatos NUNCA el
    # valor de la clave (el router la devuelve enmascarada).
    # ------------------------------------------------------------------

    def claves(self):
        """Claves del router con su salud real (sin valores de clave)."""
        tok = self._token()
        if not tok:
            return {"ok": False,
                    "error": "sin credenciales de administración"}
        cod, datos = self._pedir("GET", "/api/keys", token=tok)
        if cod != 200:
            return {"ok": False, "error": datos.get("error", "error")}
        claves = datos.get("keys") if isinstance(datos, dict) else datos
        limpios = []
        for k in (claves or []):
            limpios.append({
                "id": k.get("id"),
                "platform": k.get("platform"),
                "label": k.get("label") or "",
                "enabled": bool(k.get("enabled")),
                "status": k.get("status") or "unknown",
                "lastCheckedAt": k.get("lastCheckedAt") or "",
                "lastHealthyAt": k.get("lastHealthyAt") or "",
                "lastHealthError": k.get("lastHealthError") or "",
                "autoHealthCheck": k.get("autoHealthCheck") is not False,
                "modelsAvailable": k.get("modelsAvailable"),
                "modelCount": len(k.get("models") or []) if k.get("models")
                              else None,
            })
        return {"ok": True, "claves": limpios}

    @staticmethod
    def _estado_de_clave(k):
        """Traduce la salud del router a VERDE / AMARILLO / ROJO.

        Reglas (del dato real del router, no de que exista la clave):
          VERDE   → status healthy (el router la vio funcionar de verdad)
          ROJO    → el router dictaminó la credencial: status invalid /
                    revoked / expired, o unhealthy con motivo de
                    autenticación (401/403) en la última comprobación
          AMARILLO→ cualquier otra cosa: sin comprobar aún (unknown), en
                    enfriamiento, desactivada, unhealthy por un fallo que no
                    es de la clave (timeout, cuota puntual…) o proveedor del
                    que el router no puede comprobar la clave por política
                    (LLMTR)

        Un corte puntual del proveedor (timeout) NO es rojo: el motivo del
        error manda sobre el estado, y un fallo de transporte es «ahora no
        se sabe», no «la clave está mal».
        """
        st = str(k.get("status") or "").lower()
        err = str(k.get("lastHealthError") or "").lower()
        if not k.get("enabled"):
            return "amarillo", "clave desactivada"
        if st == "healthy":
            return "verde", ""
        # El router ya sabe que la credencial no sirve: eso es rojo.
        if st in ("invalid", "revoked", "expired"):
            return "rojo", k.get("lastHealthError") or "clave rechazada"
        if st == "unhealthy":
            if any(c in err for c in ("401", "403", "auth", "invalid",
                                      "revoked", "expired", "permission")):
                return "rojo", k.get("lastHealthError") or "clave rechazada"
            # Fallo sin autenticación de por medio (red, cuota puntual…):
            # el router la mantiene «unhealthy», pero la CAUSA no es la clave.
            return "amarillo", k.get("lastHealthError") or "fallo del proveedor"
        if any(c in err for c in ("401", "403", "auth", "invalid")):
            return "rojo", k.get("lastHealthError") or "clave rechazada"
        return "amarillo", "sin comprobar todavía"

    def proveedores_estado(self):
        """Proveedores con su estado REAL agregado de sus claves.

        Verde si alguna clave funciona, rojo si todas fallan por
        autenticación, amarillo en cualquier otro caso (incluido «sin
        claves»). Nunca se inventa lo que el router no sabe.
        """
        cl = self.claves()
        if not cl.get("ok"):
            return cl
        por_plataforma = {}
        for k in cl["claves"]:
            por_plataforma.setdefault(k.get("platform") or "?", []).append(k)
        salida = []
        for plataforma, claves in sorted(por_plataforma.items()):
            estados = [self._estado_de_clave(k) for k in claves]
            if any(e[0] == "verde" for e in estados):
                estado, motivo = "verde", ""
            elif all(e[0] == "rojo" for e in estados):
                estado, motivo = "rojo", estados[0][1] or "clave rechazada"
            else:
                estado, motivo = "amarillo", next(
                    (e[1] for e in estados if e[1]), "sin comprobar")
            comprobado = max((k.get("lastCheckedAt") or "")
                             for k in claves)
            funcionando = max((k.get("lastHealthyAt") or "")
                              for k in claves)
            salida.append({
                "platform": plataforma,
                "claves": len(claves),
                "activas": len([k for k in claves if k.get("enabled")]),
                "estado": estado,
                "motivo": motivo,
                "ultimaComprobacion": comprobado,
                "ultimaVezOk": funcionando,
            })
        return {"ok": True, "proveedores": salida}

    # ------------------------------------------------------------------
    # Prueba general de modelos (v15.18.1)
    # ------------------------------------------------------------------

    def probar_modelos(self, solo_proveedor=None, concurrencia=3):
        """Prueba REAL de cada modelo activo, con concurrencia limitada.

        Reutiliza `probar_modelo()` (la misma ruta que el botón
        individual: `POST /api/models/:id/test`), así que no hay dos
        mecanismos. La concurrencia por defecto es 3: el router es un
        proceso solo y cientos de peticiones simultáneas lo ahogarían (y
        a los proveedores gratuitos, su cuota).

        Devuelve el resumen; cada resultado se conserva aunque otro falle.
        """
        mods = self.modelos()
        if not mods.get("ok"):
            return mods
        objetivos = [m for m in mods["modelos"] if m.get("enabled")]
        if solo_proveedor:
            objetivos = [m for m in objetivos
                         if m.get("platform") == solo_proveedor]
        if not objetivos:
            return {"ok": True, "total": 0, "correctos": 0, "fallos": 0,
                    "resultados": []}
        # La sesión del router se comparte: se abre UNA vez aquí para no
        # hacer login por modelo.
        if self._token() is None:
            return {"ok": False, "error": "sin sesión de administración"}
        resultados = [None] * len(objetivos)
        from concurrent.futures import ThreadPoolExecutor

        def _uno(i):
            m = objetivos[i]
            r = self.probar_modelo(m.get("id"))
            resultados[i] = {
                "id": m.get("id"),
                "platform": m.get("platform"),
                "modelId": m.get("modelId"),
                "displayName": m.get("displayName") or m.get("modelId"),
                "ok": bool(r.get("ok")),
                "error": r.get("error") or "",
                "detalle": r.get("resultado") or {},
                "ts": datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S"),
            }

        with ThreadPoolExecutor(max_workers=max(1, concurrencia)) as ex:
            list(ex.map(_uno, range(len(objetivos))))
        return {"ok": True,
                "total": len(resultados),
                "correctos": len([r for r in resultados if r and r["ok"]]),
                "fallos": len([r for r in resultados if r and not r["ok"]]),
                "resultados": [r for r in resultados if r]}

    def refrescar_catalogo(self):
        """Fuerza la resincronización del catálogo del router."""
        tok = self._token()
        if not tok:
            return {"ok": False, "error": "sin credenciales de administración"}
        cod, datos = self._pedir("POST", "/api/models/sync", {}, token=tok,
                                 timeout=120)
        if cod not in (200, 201, 202):
            # el router sincroniza sólo; si no expone la ruta, se dice claro
            return {"ok": False,
                    "error": datos.get("error",
                                       "el router no expone sincronización "
                                       "manual; el catálogo se refresca "
                                       "solo cada 12 h")}
        return {"ok": True, "resultado": datos}
