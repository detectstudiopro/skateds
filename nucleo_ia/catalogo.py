"""Catálogo: capacidades por modelo y filtro de disponibilidad con motivos.

Extraído de SkateDS 15.14.1 (`servidor.py`: ia_capacidad y el filtro de
catalogo_modelos), generalizado:

- El descubrimiento de modelos (qué proveedores existen y con qué capacidades)
  es de **cada aplicación**; el núcleo sólo aplica el filtro común sobre lo que
  la app le pase.
- Los fallos específicos de una app (p. ej. caché de modelos caídos de
  OpenCode) se inyectan como ganchos `motivo_modelo` / `motivo_fuente`.
- Un modelo no disponible **sigue apareciendo** en el catálogo (para poder
  mirarlo), con `disponible=False` y `motivo` resuelto con HECHOS.
"""


def capacidad(modelo):
    """Capacidad REAL según lo que el nombre declara.

    Groq no publica capacidades en /models: whisper = transcripción de audio,
    TTS/orpheus = voz sintética, guard/safeguard = moderación. El resto,
    chat/texto. No se atribuye a nadie separación de fuentes ni generación
    musical.
    """
    n = str(modelo or "").lower()
    if "whisper" in n:
        return "audio: transcripción"
    if "tts" in n or "orpheus" in n or "playai" in n:
        return "audio: voz sintética"
    if "guard" in n or "safeguard" in n:
        return "moderación"
    return "texto"


def aplicar_disponibilidad(catalogo, caidos=(), fuentes_off=(),
                           gestor_pausas=None, motivo_modelo=None,
                           motivo_fuente=None, pre_resueltos=False):
    """Resuelve `disponible`/`motivo` de cada candidato, con esta prioridad:

    1. caído en esta llamada  2. deshabilitado por su proveedor
    3. obsoleto (deprecated)  4. de pago
    5. motivo del modelo (gancho de la app)   6. motivo de la fuente (gancho)
    7. apagada por el administrador  8. en pausa por un fallo reciente

    Devuelve una lista NUEVA de dicts (nunca modifica la entrada).

    `pre_resueltos=True` es el modo de los candidatos FIJOS: la entrada ya
    trae `disponible`/`motivo` resueltos por su propio proveedor (p. ej.
    «no hay clave de Groq») y NO se recalcula nada sobre ella; sólo se
    aplican (igual que en SkateDS 15.14.1):

      · caído en esta llamada → se SOBRESCRIBE sin condición;
      · apagada por el administrador → sólo si todavía está disponible;
      · en pausa por un fallo reciente → sólo si todavía está disponible.

    Los descubrimientos (dinámicos) van con `pre_resueltos=False`: sus
    `disponible`/`motivo` se sobrescriben SIEMPRE con la cadena de arriba.
    """
    caidos = set(caidos or ())
    apagadas = set(fuentes_off or ())
    salida = []
    for c in (catalogo or ()):
        if not isinstance(c, dict):
            continue
        c = dict(c)
        fuente = c.get("fuente") or ""
        if pre_resueltos:
            # Los hechos del proveedor se respetan; sólo mandan caídas,
            # apagado manual y pausa reciente (en ese orden de condición).
            if fuente and fuente in caidos:
                c["disponible"], c["motivo"] = False, "caído en esta llamada"
            if c.get("disponible", True) and fuente in apagadas:
                c["disponible"], c["motivo"] = (False,
                                                "apagada por el administrador")
            elif c.get("disponible", True) and gestor_pausas is not None:
                caida, motivo_c = gestor_pausas.fuente_caida(fuente)
                if caida:
                    c["disponible"], c["motivo"] = False, motivo_c
            salida.append(c)
            continue
        motivo = ""
        if fuente and fuente in caidos:
            motivo = "caído en esta llamada"
        elif not c.get("habilitado", True):
            motivo = "deshabilitado por su proveedor"
        elif str(c.get("estado", "")).lower() == "deprecated":
            motivo = "obsoleto"
        elif c.get("gratuito") is False:
            motivo = "de pago: aquí no se paga por un modelo"
        elif motivo_modelo is not None:
            motivo = str(motivo_modelo(c) or "")
        if not motivo and motivo_fuente is not None:
            motivo = str(motivo_fuente(c) or "")
        if not motivo and fuente in apagadas:
            motivo = "apagada por el administrador"
        if not motivo and gestor_pausas is not None:
            caida, motivo_c = gestor_pausas.fuente_caida(fuente)
            if caida:
                motivo = motivo_c
        c["disponible"] = not motivo
        c["motivo"] = motivo
        salida.append(c)
    return salida


def componer(*listas):
    """Concatena descubrimientos de varios orígenes conservando el orden.

    La unicidad no se impone aquí: dos orígenes pueden declarar el mismo
    modelo a propósito (la app decide si deduplicar).
    """
    salida = []
    for lista in listas:
        for c in (lista or ()):
            if isinstance(c, dict):
                salida.append(c)
    return salida
