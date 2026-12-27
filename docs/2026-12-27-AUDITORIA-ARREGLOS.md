# Auditoria 27/12/2026 — arreglos (SkateDS)

Auditoria externa de només lectura verificada punt per punt.
Errors de l'informe: la VPS és Time4VPS (no OuiHeberg).

## 4. Checkout de producció brut — NETEJAT 27/12

- Estat trobat: HEAD 15.20.41 (760c477), 4 commits darrere
  d'origin/main (36a1854 docs, 08cc2b9 sync 15.20.42, cb70cca
  seguretat 15.20.43, 3853c2e docs auditoria), 11 fitxers
  modificats + 4 docs sense trackejar.
- Verificat abans de tocar res: el codi en producció ja era el de
  GitHub 15.20.43 (cap diferència de codi contra origin/main);
  només diferien README.md (vell), CHANGELOG.md (sense l'entrada
  de l'auditoria) i els 4 docs sense trackejar, idèntics als del
  repo.
- Albert va autoritzar expressament: «Neteja skateds» (27/12).
- Còpia prèvia de l'estat a
  `/srv/copias/skateds-checkout-brut-20261227/` (git-status,
  git-diff.patch, README/CHANGELOG/version i els 4 docs).
  Sense dades ni secrets: els fitxers de dades estan ignorats
  per git i no es van tocar.
- Neteja: retirats els 4 docs sense trackejar (idèntics a origin,
  guardats a la còpia) i `git reset --hard origin/main`.
- Resultat verificat: checkout net (`git status` buit),
  HEAD = origin/main (3853c2e), version.txt 15.20.43, servei
  skateds actiu, https://skateds.duckdns.org/ HTTP 200 i
  /version.txt servit 15.20.43. Producció intacta.

## 2. Backups a Google Drive — PENDENT DE REAUTORITZACIÓ D'ALBERT

- Token OAuth de rclone caducat des del 26/12/2026: pujada de
  skateds-datos a drive:mds/skateds fallant (també SoundDS i
  LibraryDS). Còpies locals OK (26 i 27/12 a /srv/backups).
- `datos/rclone.conf` a permisos 600. Queda una segona còpia
  antiga a l'arrel de l'app, també 600 i amb el token mort; es
  pot esborrar quan Drive torni a funcionar.
- Error trobat: el primer script preparat
  (`/srv/backups/reconnectar-drive.sh`) no serveix des del mòbil:
  `rclone config reconnect` espera el retorn OAuth a
  127.0.0.1:53682 de la VPS, però si Albert obre l'enllaç al
  mòbil Google redirigeix al 127.0.0.1 del mòbil i el codi no
  arriba mai a la VPS.
- Alternativa real preparada (sense executar encara):
  `/srv/backups/reconnectar-drive-mobil.sh` en 2 passos.
  1. `iniciar`: Muse arrenca rclone en sessió tmux a la VPS amb
     `--auth-no-open-browser` i passa a Albert l'enllaç de Google.
  2. Albert l'obre al mòbil, accepta amb el compte de les còpies
     i enganxa al xat l'adreça sencera 127.0.0.1:53682/... encara
     que la pàgina doni error (porta state+code, un sol ús).
  3. `completar '<adreça>'`: Muse rejuga aquell retorn contra el
     127.0.0.1:53682 de la VPS, rclone desa el token nou, es
     comprova `lsd drive:mds` i es pugen les còpies del 26 i
     27/12 de SoundDS, SkateDS i LibraryDS.
- Pendent: que Albert digui quan ho fem (ha de ser en directe,
  el codi caduca en minuts). Fins llavors les còpies locals
  diàries continuen funcionant; només falta la pujada a Drive.

## Tancament Drive — FET I VERIFICAT (27/12/2026, ~07:30 CET)

- Albert va afegir `http://127.0.0.1:53682/` als URI de
  redireccionament del client OAuth propi i va publicar l'app
  (de «Proves» a «Producció»: era la causa de la caducitat als
  7 dies; el client per defecte de rclone donava
  `rate_limit_exceeded` i es va descartar).
- Reautoritzat amb `reconnectar-drive-mobil.sh` (enllaç a Safari
  + adreça d'error enganxada al xat; callback HTTP 200). Token
  nou desat i sincronitzat a les dues `rclone.conf` (600).
- Pujades i verificades a Drive (`drive:mds/`) les còpies del
  26 i 27/12 de SoundDS, SkateDS i LibraryDS (6 fitxers,
  llistat rclone confirmat amb mides).
- Cron 03:30/03:45 reprèn la pujada diària automàtica.
  Pendent: confirmar la primera pujada automàtica (28/12).
