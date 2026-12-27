# Auditoria 27/12/2026 — arreglos (SkateDS)

Auditoria externa de només lectura verificada punt per punt.
Errors de l'informe: la VPS és Time4VPS (no OuiHeberg).

## 4. Checkout de producció brut — VERIFICAT, NETEJA PENDENT

- Estat real: HEAD 15.20.41, 3 commits darrere d'origin/main
  (36a1854 docs, 08cc2b9 sync 15.20.42, cb70cca seguretat
  15.20.43), 11 fitxers modificats + 4 docs sense trackejar.
- El codi en producció és el de GitHub 15.20.43 (version.txt
  servit 15.20.43, servei actiu): només difereix README.md
  (vell) i els 4 docs sense trackejar, que ja existeixen al repo.
  Fràgil, no trencat: un reset sense revisar perdria diferències.
- Neteja preparada i segura: còpia prèvia de l'estat, després
  deixar el checkout = origin/main sense tocar dades
  (datos/, usuarios.json, claves_pro.json, config, smtp).
  Pendent d'executar amb confirmació expressa d'Albert en el
  moment de fer-la, perquè és una operació sobre el checkout viu.

## 2. Backups a Google Drive — PENDENT DE REAUTORITZACIÓ D'ALBERT

- Token OAuth de rclone caducat des del 26/12/2026: pujada de
  skateds-datos a drive:mds/skateds fallant (també SoundDS i
  LibraryDS). Còpies locals OK (26 i 27/12 a /srv/backups).
- `datos/rclone.conf` endurit a permisos 600 (era 640). Queda una
  segona còpia antiga a l'arrel de l'app, també 600 i amb el token
  mort; es pot esborrar quan Drive torni a funcionar.
- Preparat `/srv/backups/reconnectar-drive.sh` perquè Albert
  reautoritzi amb el seu compte i es pugin les còpies pendents.
