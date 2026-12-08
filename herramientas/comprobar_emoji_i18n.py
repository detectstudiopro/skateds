#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Guardián de los diccionarios de i18n — SkateDS.

Comprueba que ningún idioma pierda un emoji que los demás conservan.

El fallo que lo motivó: en `dic_es.js` dos botones de Reglamento se habían
quedado con «?» donde los otros tres idiomas tenían 🔄. El navegador dibuja
el hueco como interrogante, y no se ve en capturas: solo lo ve quien entra
en la aplicación.

Regla (a prueba de falsos positivos): para una clave que exista en los cuatro
diccionarios, si al menos dos de los otros idiomas llevan un emoji y este no
lleva ninguno, y además el valor empieza por un carácter que no es ni letra ni
número (o está vacío), se avisa. Un idioma que decide no poner emoji donde los
demás sí lo ponen, con texto normal, no molesta.

Uso:
    python3 herramientas/comprobar_emoji_i18n.py          # sale 0 o 1
    python3 herramientas/comprobar_emoji_i18n.py --ver    # enseña lo que mira
"""

import os
import re
import sys

AQUI = os.path.dirname(os.path.abspath(__file__))
RAIZ = os.path.dirname(AQUI)
CARPETA = os.path.join(RAIZ, "js", "i18n")

IDIOMAS = ("es", "ca", "eu", "gl")

# Bloques de emoji y símbolos que se dibujan como icono.
EMOJI = re.compile(
    "[\U0001f000-\U0001faff"  # emoji y pictogramas
    "\U00002600-\U000027bf"  # símboles diversos (🔄, ⬇️…)
    "\U00002b00-\U00002bff"  # flechas y estrellas
    "\U0001f1e6-\U0001f1ff"  # banderas regionales
    "]"
)


def leer_diccionario(ruta):
    """Lee un dic_xx.js y devuelve {clave: valor} sin interpretar JavaScript."""
    valores = {}
    with open(ruta, encoding="utf-8") as f:
        texto = f.read()
    for m in re.finditer(r'"([A-Za-z0-9_.]+)":\s*"((?:[^"\\]|\\.)*)"', texto):
        valores[m.group(1)] = m.group(2)
    return valores


def empieza_por_no_texto(valor):
    """True si el valor empieza por un signo raro (?, □, …) o está vacío."""
    v = (valor or "").strip()
    if not v:
        return True
    return not (v[0].isalnum() or v[0] in "«\"'(¡¿¡")


def main():
    verbose = "--ver" in sys.argv
    if not os.path.isdir(CARPETA):
        print("No encuentro la carpeta de diccionarios: %s" % CARPETA)
        return 1

    dicc = {}
    for idioma in IDIOMAS:
        ruta = os.path.join(CARPETA, "dic_%s.js" % idioma)
        if not os.path.isfile(ruta):
            print("Falta el diccionario: %s" % ruta)
            return 1
        dicc[idioma] = leer_diccionario(ruta)

    comunes = set(dicc[IDIOMAS[0]])
    for idioma in IDIOMAS[1:]:
        comunes &= set(dicc[idioma])

    fallos = []
    for clave in sorted(comunes):
        for idioma in IDIOMAS:
            valor = dicc[idioma][clave]
            if EMOJI.search(valor):
                continue
            otros = [dicc[o][clave] for o in IDIOMAS if o != idioma]
            con_emoji = sum(1 for v in otros if EMOJI.search(v))
            if con_emoji >= 2 and empieza_por_no_texto(valor):
                fallos.append(
                    (clave, idioma, valor, [v for v in otros if EMOJI.search(v)][0])
                )

    print(
        "Diccionarios revisados: %s (%d claves comunes)"
        % (", ".join(IDIOMAS), len(comunes))
    )
    if verbose:
        print(
            "Con emoji: %s"
            % ", ".join(
                "%s=%d" % (i, sum(1 for v in dicc[i].values() if EMOJI.search(v)))
                for i in IDIOMAS
            )
        )

    if fallos:
        print("\nSE PERDIÓ UN EMOJI en %d sitio(s):" % len(fallos))
        for clave, idioma, valor, referencia in fallos:
            print("  · %-34s [%s] %r" % (clave, idioma, valor[:46]))
            print("    %-34s otros idiomas: %r" % ("", referencia[:46]))
        print("\nPon el emoji que llevan los demás, no un signo suelto.")
        return 1

    print("Sin emoji perdidos: OK")
    return 0


if __name__ == "__main__":
    sys.exit(main())
