# SkateDS 15.20.43 — sessions i claus Pro amb hash, CSRF Origin (2026-12-26)

Autoritzat per Albert: «Endavant» (arreglar seguretat: sessions i claus Pro
en clar → només hash; CSRF Origin), sense trencar el login existent.

## Què fallava

- `sesiones.json` guardava el token de sessió **en clar** com a clau del
  dict: qui llegís el fitxer podia fer servir qualsevol sessió viva.
- `claves_pro.json` i `pro_solicitudes.json` guardaven la clau Pro **en
  clar**, i el panel admin la tornava a mostrar/copiar/reenviar.
- POST sense comprovació d'`Origin` (només `SameSite=Lax` a la cookie).

## Arreglo

- Sessions: format v2 `{"v":2,"sesiones":{sha256(token): sessió}}`. En
  llegir el format antic, els tokens es passen a hash i es reescriu el
  fitxer: les sessions obertes continuen valent.
- Claus Pro: a disc només `clave_hash` (SHA-256) i `clave_pista`
  (`MDS-…XXXX`, últims 4). Migració automàtica en llegir els dos
  magatzems; la clau de cada client continua funcionant i activant el
  seu dispositiu. La clau sencera només es veu **una vegada**, en
  crear-la/confirmar el pagament (i al correu d'aquell moment).
- Panel admin: la llista mostra la pista; ja no hi ha botó de copiar la
  clau vella. Revocar funciona amb la pista o amb la clau sencera.
- CSRF: tot POST amb capçalera `Origin` ha de coincidir amb
  `Host`/`X-Forwarded-Host`; si no, 403. Sense `Origin` (curl, Home
  Assistant) passa, perquè no hi ha cookie aprofitable per tercers.

## Errades / límits honestos

- **Reenviar una clau Pro ja no és possible** (ni des de sol·licituds ni
  des de claus manuals): només en queda l'empremta. Si un client la perd,
  es revoca i se n'hi crea una altra. El servidor ho diu clarament (400)
  en lloc de fingir l'enviament.
- Confirmar un pagament ja confirmat ja no torna la clau (`ya_existente`
  amb pista).
- El hash és SHA-256 sense sal: correcte per a tokens/claus aleatoris de
  64/16 hex (no són contrasenyes humanes); no protegeix si la clau es
  filtra per una altra via (correu, captura).
- Pendent sense canvi: projecte gran sense provar per Albert, `sw.js`
  kill-switch, secrets duplicats a la VPS, icona sense confirmar.

- **Errada trobada en desplegar**: la primera versió migrava amb
  `any(...)`, que s'atura a la primera clau: a producció només 1 de 7
  claus havia passat a hash. Corregit migrant-les totes i verificat a
  producció (0 en clar). Les proves locals amb una sola clau no ho van
  veure; ara la prova en fa servir diverses.

## Proves (local, dades de prova)

- Sessió legacy (token en clar a disc) → `/api/rol` 200 i fitxer reescrit
  en v2 sense el token.
- Clau Pro antiga en clar → entra i activa dispositiu; fitxers sense la
  clau en clar després de la migració.
- Admin: crear clau (es veu una vegada), llistar (només pista), revocar
  per pista → la clau deixa d'entrar (401).
- CSRF: Origin dolent → 403; Origin bo → 200; sense Origin → 200.
- `py_compile` i `node --check` OK.

## Desplegament i reversió

- Còpia prèvia de producció 15.20.42 a `/srv/copias/` (veure CHANGELOG).
- Reversió: restaurar la còpia i `systemctl restart skateds`. Ojo: en
  revertir, les sessions v2 i les claus amb hash deixen de ser llegibles
  per la 15.20.42 (caldria tornar a entrar i recrear claus Pro); per això
  la còpia inclou també els fitxers de dades afectats.
