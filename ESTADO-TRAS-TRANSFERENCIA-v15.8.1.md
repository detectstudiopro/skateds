SkateDS v15.8.1 — estado tras la transferencia (SIN reiniciar)
Fecha: 2026-11-09 12:43

TRANSFERENCIA
  12 ficheros subidos, 1 sesión SFTP por fichero, 1 intento cada uno.
  Verificación por descarga (tamaño + MD5): 12/12 OK.
    app.py              30d0b9a16622dd7d42b1b1821faa17d8   1594
    servidor.py         c05dec5fef5bc608f7e336ab6a570864  444456
    backup.py           b03ec4fb86c8e38730d2a463e29915ab   22707
    index.html          877e7dae674429477159d7de1d29696f   94160
    manifest.webmanifest 77d5709514604bf159e2692757cc836f    514
    sw.js               3ff43b50e5ef346549a6c63600f83626    6476
    favicon.ico         0a7f0666735840f7bf6faf7d48c76377    6119
    version.txt         c798caa7cbfcf1588d3db3a91f29ed39       7
    estilo.css          6f34ebe235661ef197092829d32b8ce1  176344
    icono-64.png        2423cff6620a19b7a1e5b1a0418b6838    4095
    icono-128.png       09e7aa3a0ef2e6d3f56c9d4c69d70f37    8458
    icono-192.png       0726dc1293f238837dd6f9b949fef5c9   12839

DATOS (no se han tocado)
  10/10 ficheros idénticos a la copia previa (MD5 iguales): 0 modificados.
    usuarios.json 7080efcc6db2a6eda059c1d87830823d  (9 usuarios, 5 admins activos)
    sesiones.json 1df6c764457be4642f9e85c1797e3f6b
    config.json b94fe89026a83c1cd15a2f3a1345d252 / claves_pro.json
    aa36e0bfd402bc6c9afc763a2aaaa9e6 / free_prueba.json
    78c5b9d67c714eb961d45cb1c10ffbc1 / oidc.json
    76935e84a4d7dd2399438c947dc8a366 / biblioteca_fuentes.json
    58af1a46d731cee0dd14d91e3b0f934a / proyectos_usuarios.json
    ed9cb659017336dd0162697ebe702375 / acceso.json
    952cd95ac4b906a430248d0ff948b6d0 / ia_tiempo_real.json
    6eb30410cb428c2d7a1debb084b3114d

ESTADO DE PRODUCCIÓN AHORA MISMO (proceso SIN reiniciar)
  /favicon.ico              200 6119 bytes image/vnd.microsoft.icon  ← estático: YA VIGENTE
  /manifest.webmanifest     303                                        ← código: espera reinicio
  login                     sin class="zona"                           ← código: espera reinicio
  marcadores de código      9 fallos de 20                             ← código: espera reinicio
  usuarios y roles          intactos

REVERSIÓN SI HACE FALTA
  ./revertir-skateds.sh /tmp/backup-prod-skateds-20261109_122721
  (devuelve los 12 ficheros; nunca toca datos/) + reiniciar en OuiPanel
