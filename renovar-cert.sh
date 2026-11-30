#!/usr/bin/env bash
# Mantiene al día el certificado de MusicDetectStudio.
#
# POR QUÉ EXISTE: Home Assistant no permite montar la carpeta /ssl (donde el
# add-on DuckDNS deja el certificado) dentro de una app local, así que la app
# no puede leerlo directamente. Este script se lo copia a la carpeta de la
# app, que Home Assistant sí incluye en sus copias de seguridad.
#
# CÓMO SE MANTIENE AL DÍA: crond lo ejecuta cada 6 horas, y además cada vez
# que arranca la Raspberry. Si el certificado de DuckDNS cambia, se copia el
# nuevo; si no ha cambiado, no se toca nada.
#
# Se puede lanzar a mano:  bash /share/musicdetectstudio/renovar-cert.sh
#
# Es discreto: si no puede hacer nada (por ejemplo, si /ssl no existe),
# termina sin decir nada y sin molestar.

set -u

ORIGEN=/ssl
DESTINO=/share/musicdetectstudio/tls
LOG="$DESTINO/renovaciones.log"

[ -r "$ORIGEN/fullchain.pem" ] || exit 0
[ -r "$ORIGEN/privkey.pem" ]   || exit 0

mkdir -p "$DESTINO" 2>/dev/null || exit 0

# Si ya es el mismo, no se toca nada: no se despierta a nadie ni se ensucia.
if cmp -s "$ORIGEN/fullchain.pem" "$DESTINO/fullchain.pem" 2>/dev/null; then
  exit 0
fi

# Comprobaciones sencillas antes de usar los archivos (no hace falta openssl:
# basta con que sean los bloques de texto que deben ser, y que no estén vacíos).
cab() { head -c 40 "$1" 2>/dev/null; }
[ "$(cab "$ORIGEN/fullchain.pem")" = "-----BEGIN CERTIFICATE-----" ] || exit 0
[ "$(cab "$ORIGEN/privkey.pem")"   = "-----BEGIN " ] || exit 0
[ -s "$ORIGEN/fullchain.pem" ] || exit 0
[ -s "$ORIGEN/privkey.pem" ]   || exit 0

# Copia a temporal y renombrado: nunca queda un certificado a medias, ni
# aunque la Raspberry se apague en mitad.
cp "$ORIGEN/fullchain.pem" "$DESTINO/fullchain.pem.nuevo" 2>/dev/null || exit 0
cp "$ORIGEN/privkey.pem"   "$DESTINO/privkey.pem.nuevo"   2>/dev/null || exit 0
chmod 600 "$DESTINO/privkey.pem.nuevo" 2>/dev/null
[ "$(cab "$DESTINO/fullchain.pem.nuevo")" = "-----BEGIN CERTIFICATE-----" ] || {
  rm -f "$DESTINO"/*.nuevo; exit 0; }
[ "$(cab "$DESTINO/privkey.pem.nuevo")"   = "-----BEGIN " ] || {
  rm -f "$DESTINO"/*.nuevo; exit 0; }

mv "$DESTINO/fullchain.pem.nuevo" "$DESTINO/fullchain.pem" 2>/dev/null || exit 0
mv "$DESTINO/privkey.pem.nuevo"   "$DESTINO/privkey.pem"   2>/dev/null || exit 0

echo "$(date -u +%Y-%m-%dT%H:%M:%SZ) certificado actualizado desde DuckDNS" \
  >> "$LOG" 2>/dev/null