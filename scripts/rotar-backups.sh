#!/bin/sh
# ═══════════════════════════════════════════════════════════════════════
#  Rotació de copies de seguretat de SkateDS (backups_locales)
#
#  Ús:
#    ./rotar-backups.sh                 # executa la rotació (protegeix i retira)
#    ./rotar-backups.sh --dry-run       # explica què faria SENSE tocar res
#    ./rotar-backups.sh --dry-run -v    # idem + detall de cada copia
#    ./rotar-backups.sh --keep 8        # canvia el nº de copies a conservar
#
#  Política per defecte: conserva les 5 copies més recents a backups_locales,
#  les antigues les empaqueta i verifica a
#  ~/Backups-Comprimidos/AlbertAI-20261112/SkateDS-rotacion/ abans de retirar
#  l'original. Mai sobreescriu zips existents. Idempotent.
# ═══════════════════════════════════════════════════════════════════════
AQUI="$(cd "$(dirname "$0")" && pwd)"
PY="${PYTHON:-/usr/bin/python3}"
[ -x "$PY" ] || PY=/Library/Frameworks/Python.framework/Versions/3.14/bin/python3
exec "$PY" "$AQUI/rotar_backups.py" "$@"
