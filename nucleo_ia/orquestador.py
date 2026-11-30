"""Orquestador: selección de modelos según la tarea y consolidación.

Extraído de SkateDS 15.14.1 (`servidor.py`, orquestador_puntuar /
orquestador_seleccionar / orquestador_estado / orquestador_consolidar).

La prioridad acordada (sin cambiar):

1) gratuito  2) disponible  3) capaz  4) contexto  5) límites
6) adecuación a la tarea  7) estabilidad; latencia medida como último
desempate (la desconocida va delante: contra ella no hay nada en su contra).

Desacople: la tabla de contextos por tarea y las latencias medidas entran por
parámetro. `TAREAS_CONTEXTO` es la base genérica; **cada aplicación fusiona sus
tareas propias** al usar el núcleo (el criterio `.get(tarea, 0)` se conserva,
igual que en el original).
"""

TAREAS_CONTEXTO = {
    "general": 0, "busqueda": 0, "clasificacion": 0, "recomendaciones": 0,
    "analisis": 4096,
    "reescritura": 8192, "idea": 8192, "explicacion": 8192,
}


def tareas_con_contexto(**extra):
    """Tabla base fusionada con las tareas propias de la aplicación.

    >>> tareas = tareas_con_contexto(montaje=4096, reglamento=16384)
    """
    tabla = dict(TAREAS_CONTEXTO)
    for k, v in (extra or {}).items():
        try:
            tabla[str(k)] = max(0, int(v))
        except (TypeError, ValueError):
            continue
    return tabla


def puntuar(c, tarea, tareas_contexto=None, latencias=None):
    """La prioridad acordada, convertida en números para poder ordenar."""
    tareas = TAREAS_CONTEXTO if tareas_contexto is None else tareas_contexto
    latencias = {} if latencias is None else latencias
    minimo = tareas.get(tarea, 0)
    ctx = int(c.get("contexto") or 0)
    sal = int(c.get("salida") or 0)
    gratis = c.get("gratuito")
    nivel_gratis = 2 if gratis is True else (0 if gratis is False else 1)
    disponible = 1 if c.get("disponible", True) else 0
    capacidad = 1 if (sal == 0 or sal >= 256) else 0
    adecuacion = 1 if (minimo == 0 or (ctx > 0 and ctx >= minimo)) else 0
    estabilidad = {"active": 3, "": 3, "beta": 2, "alpha": 1}.get(
        str(c.get("estado", "")).strip().lower(), 1)
    latencia = latencias.get(c.get("fuente", ""), -1.0)
    return (-nivel_gratis, -disponible, -capacidad, -ctx, -sal,
            -adecuacion, -estabilidad, latencia)


def seleccionar(tarea, catalogo, caidos=(), tareas_contexto=None,
                latencias=None):
    """Los candidatos que se pueden probar, en el orden acordado.

    Fuera: lo caído, lo no disponible y lo que es de pago. El resto se ordena
    con `puntuar`. El orden es ESTABLE, así que a igualdad se respeta el orden
    de entrada.
    """
    caidos = set(caidos or ())
    validos = []
    for c in catalogo:
        if not isinstance(c, dict) or not c.get("fuente"):
            continue
        if c.get("fuente") in caidos:
            continue
        if c.get("disponible") is False:
            continue
        if c.get("gratuito") is False:
            continue
        validos.append(c)
    return sorted(validos, key=lambda c: puntuar(c, tarea, tareas_contexto,
                                                 latencias))


def estado_tarea(solicitud, tarea):
    """El estado de una tarea: lo pedido, lo conseguido y cada intento.

    Se conserva aunque se cambie de proveedor a mitad: eso es lo que impide
    perder trabajo.
    """
    return {"solicitud": str(solicitud or ""),
            "tarea": str(tarea or "general"), "parcial": "",
            "resultado": "", "ruta": [], "intentos": []}


def consolidar(parcial, nuevo):
    """Une lo conseguido antes con lo nuevo SIN repetir nada.

    Contención (uno contiene al otro → el mayor), solape de línea (el segundo
    empezaba por lo que el primero acababa) y, por último, concatenación
    quitando las líneas que ya estaban.
    """
    if not parcial:
        return nuevo or ""
    if not nuevo:
        return parcial
    if parcial in nuevo:
        return nuevo
    if nuevo in parcial:
        return parcial
    a = parcial.rstrip().splitlines()
    b = nuevo.lstrip().splitlines()
    while a and b and a[-1].strip() and a[-1] == b[0]:
        b.pop(0)
    if not b:
        return "\n".join(a)
    salidas = list(a)
    for linea in b:
        if linea.strip() and any(linea == x for x in a):
            continue
        salidas.append(linea)
    return "\n".join(salidas)
