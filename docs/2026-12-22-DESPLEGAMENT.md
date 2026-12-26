# Desplegament SkateDS 15.20.42 — 2026-12-22

Autoritzat per Albert: «Endavant, desplega SkateDS 15.20.42 amb còpia prèvia i tot documentat».

- Còpia prèvia de producció (15.20.41): `/srv/copias/skateds-15.20.41-20261222.tgz` (37 MB, sense venv/dades).
- Reversió: `tar xzf /srv/copias/skateds-15.20.41-20261222.tgz -C /srv/apps && systemctl restart skateds`.
- Pujats: .gitignore, CHANGELOG.md, index.html, servidor.py, version.txt, js/app.js, js/motores/roles.js, js/i18n/dic_{es,ca,gl,eu}.js, docs d'auditoria.
- Verificat: servei actiu, https://skateds.duckdns.org/ 200, version.txt servit 15.20.42.
- Pendent d'Albert: provar a l'iPhone, guardar un projecte gran (>512 KB), entrar sense «recordar».
- No tocat: dades d'usuaris, secrets duplicats (decisió a part).
