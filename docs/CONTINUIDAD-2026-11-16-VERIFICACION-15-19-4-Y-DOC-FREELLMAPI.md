# SkateDS v15.19.4 — verificación definitiva en producción + documentación de FreeLLMAPI

**Fecha:** 2026-11-16 (13:29–14:35) · **Sin cambios en código ni en producción.**
Solo lecturas (SFTP y endpoints públicos) y dos documentos nuevos.

## 1. Verificación de producción tras el reinicio

Reinicio hecho por el usuario desde OuiPanel el 2026-11-16 13:27. Todo
comprobado **por lectura**, sin desplegar ni modificar nada:

| Comprobación | Resultado |
|---|---|
| Versión activa | **`15.19.4`** (`version.txt` y `/api/novedades`) ✓ |
| Arranque | `datos/servidor.log`: `13:27:28 pid=18 arrancando … version=15.19.4` → `bind OK` → `sirviendo en 0.0.0.0:8206` → `hilo del puerto del panel arrancado` ✓ |
| PID | **Sigue siendo 18.** No es que no se reiniciara: el contenedor reasigna el mismo PID. Pruebas de que el proceso es nuevo: (a) la línea de arranque del 13:27, (b) el comportamiento de `/api/novedades` cambió de forma incompatible con 15.19.0, (c) `datos/novedades.json` se creó a las 13:28, después del arranque |
| `/api/novedades` | `version 15.19.4`, `segundos 10`, `novedades: 1`, `versiones: ["15.19.4"]` ✓ |
| Título | `str` limpio, «Novedades de la versión 15.19.4». **Ni rastro de `"{'es': …}"`** ✓ |
| Mensajes | `puntos` = lista de objetos `{texto, solo_admin}`, no cadenas ✓ |
| Cuatro idiomas (cookie `mds_idioma`) | es / ca / eu / gl correctos en título y mensajes ✓ |
| Historial `?todas=1` | 6 versiones, de la más nueva a la más antigua ✓ |
| Audiencia | 20 mensajes visibles en total y **0 con `solo_admin`**: el filtro del servidor funciona ✓ |
| Contadores | `vistas: 0 · restantes: 1 · max_vistas: 1` ✓ |
| `datos/novedades.json` migrado | 20.749 B, 6 versiones, solo 15.19.4 activa, `titulo_crudo` y `puntos_crudos` con los 4 idiomas ✓ |
| Errores de arranque | **0.** Las 17 líneas del registro que casan «error» son todas `BrokenPipeError` de un rastreador (172.252.236.193) que corta la conexión cada ~5 min; patrón preexistente desde el 14-nov ✓ |
| `datos/novedades_vistas.json` | aún no existe: se crea con la primera visualización ✓ |

**La incidencia del despliegue anterior quedó resuelta con el reinicio**, como
estaba previsto: el 15.19.0 que corría hacía `str(v.get("titulo"))` sobre la
semilla multiidioma y dejaba `novedades` vacío.

Detalle completo en `docs/DESPLEGUE-15.19.4-REGISTRO.md` (§9).

## 2. Estado real de FreeLLMAPI en producción

Leído del registro y de los datos del servidor, no de documentación:

- Router **vivo**, `router.pid` = **36**, escuchando en `127.0.0.1:31415` **y en
  `31416`** (las dos líneas salen del mismo arranque: véase el defecto de §4).
- BD en `datos/freellmapi/freeapi.db` (2,1 MB) con WAL de 4,2 MB.
- Catálogo sincronizado: `re-applied cached monthly v2026.11.16`, sondeo a
  `https://api.freellmapi.co` cada 12 h.
- Token unificado presente (`datos/freellmapi.token`), credenciales de
  administración presentes (`datos/flm_admin.json`), copia oficial programada
  (`backups/` creada a las 04:30).
- **0 claves de proveedor**: `[Health] Checking 0 keys...`. Y `ia.flm_modelos`
  no existe en `config.json` → **0 asignaciones**.
- Config real: `ia.freellmapi_url = http://127.0.0.1:31415/v1/chat/completions`.
- Errores reales en el registro, todos de Proveedor y todos antiguos: Google
  503 («high demand») y LLMTR 410 (modelo retirado), con el router desactivando
  él solo los modelos retirados (`[ModelRetirement] … disabled`).

## 3. Documento creado

**`docs/FREELLMAPI-ARQUITECTURA-Y-MANTENIMIENTO.md`** (492 líneas).

Cubre: arquitectura y funcionamiento; arranque, ciclo de vida y persistencia;
gestión de proveedores y modelos; API y endpoints; autenticación y seguridad;
integración con SkateDS; configuración y mantenimiento; diagnóstico de errores;
recuperación y actualización; defectos conocidos; pendientes reales.

Cada apartado marca **[COMPROBADO]** (33 veces, leído del código, del registro
real o de producción hoy) frente a **[PREVISTO]** (2 veces, no implementado).
Las fuentes de cada afirmación están en §9 del documento.

**No se ha sustituido ninguna documentación anterior.** Siguen vigentes y se
referencian: `GESTION-IA-FREELLMAPI-15.16.0.md`,
`ARQUITECTURA-CONJUNTA-OP-FLM.md`, `PLAN-IMPLANTACION-OP-FLM.md`,
`DESPLEGUE-FLM-IDENTIDAD-15.16.4.md`,
`CIERRE-VERIFICACION-15.18.1.md`.

## 4. Decisiones y hallazgos que conviene recordar

1. **El PID 18 no indica falta de reinicio.** Es la trampa documentada: el
   contenedor reasigna el mismo PID. Para saber si hubo reinicio de verdad, la
   línea de arranque de `servidor.log` y el comportamiento de los endpoints, no
   el PID.
2. **`nucleo_ia` y FreeLLMAPI son dos cosas distintas.** El núcleo es Python
   puro sin red ni secretos; el router es un servidor Node. Confundirlos lleva
   a documentar funciones que no existen.
3. **El router se lanza dos veces en cada arranque** (31415 + 31416). Defecto
   conocido y **no corregido**: el hilo de arranque y el vigilante llaman a la
   vez a `asegurar()` y la guarda «puerto libre → lanzar» no es atómica.
   Impacto: ~76 MB de más por arranque. No rompe nada.
4. **0 claves y 0 asignaciones en producción** es una decisión pendiente del
   administrador, no un fallo.
5. **El WAL del router (4,2 MB) y los restos `*.pre-identidad-20261113`
   (~24 MB)** son materiales de mantenimiento, no errores.

## 4b. Segunda ronda (mismo día): arreglo del doble lanzamiento del router

**Hecho.** `flm_arranque.py` ahora toma dos cerrojos antes de decidir lanzar el
router: uno de módulo (`threading.Lock`, que cubre la carrera real entre el hilo
de arranque y el vigilante) y uno de fichero (`datos/freellmapi/arranque.lock`
con `O_CREAT|O_EXCL`, que cubre el caso de otro proceso). El huérfano se retira
y se reintenta, para que un bloqueo antiguo no deje el router sin arrancar
nunca.

**Pruebas:** 8 nuevas en `pruebas_gestion/test_flm_cerrojo_arranque.py`
(incluida la de la carpeta inexistente: sin el `makedirs`, el `O_EXCL` fallaría
y el router no arrancaría jamás). **143 OK en 9 suites.**

**Desplegado como v15.19.5:** 5 ficheros subidos y **verificados 5/5 byte a
byte**; `servidor.py`, los 4 diccionarios y los 2 JS del panel resultaron
**idénticos** a producción y no se subieron. Registro:
`docs/DESPLEGUE-15.19.5-REGISTRO.md`. **Falta el reinicio** para que el arreglo
entre en memoria.

**⚠ Disco en PRECAUCIÓN** (1,99 GB) durante esta ronda. La operación fueron
~360 KB con autorización expresa; el problema de fondo es `backups_locales/`
(3,3 GB), que sigue pendiente de poda.

## 4c. Estado real de las claves de IA (comprobado, no supuesto)

Probadas contra la API de cada proveedor (`GET /v1/models`, no consume tokens):

| Clave de SkateDS | Estado | Modelos |
|---|---|---|
| `datos/ia_groq.key` | **VÁLIDA** | 11 |
| `datos/ia_nvidia.key` | **VÁLIDA** | 33 |

Y en el catálogo de SkateDS, `groq` se marca disponible si existe la clave
(existe → disponible) y NVIDIA se descubre por su credencial. Es decir: **la IA
de SkateDS tiene por dónde salir sin el router**.

**Trampa encontrada (no corregida):** FreeLLMAPI se marca
`disponible: bool(ia_freellmapi_token())`, y el token SÍ existe. Con **0 claves
de proveedor** en el router, el panel lo presenta como disponible aunque toda
generación por esa vía vaya a fallar. No hay prueba que cubra ese caso.
Añadir Groq o NVIDIA al router **no aporta capacidad nueva** (SkateDS ya llega
a los dos directamente): lo que el router añadiría es `google`, `llmtr`,
`kilo` y `aion`, que son las plataformas que usó en sus pruebas del 14-nov.

## 4d. Tercera ronda: poda de disco e indicador «disponible»

**Poda de disco (hecha, con autorización).** Borrados los 7 backups de misiones
antiguas (post_cierre_15172, pre_importador, pre_incidencias, post_mision_rediseno
×2, pre_novedades ×2): **~3,3 GB liberados**, disco de 1,5 → **4,7 GiB libres**.
Conservados a propósito los cuatro que sirven para revertir lo vivo:
`backup-prod-pre-v15-19-5`, `backup-prod-pre-v15-19-4`,
`paquete-despliegue-v15.19.0` y **`backup-prod-pre-v15-19-0`** (36 MB, la única
instantánea de los DATOS de producción: verificado que contiene
`freellmapi/` completo con BD, WAL y `.encryption-key`, más `freellmapi.token`,
`flm_admin.json` y `flm_pruebas.json`).
Quedan aparte 394 MB en `prod-v15-8-1/` y `prod-v15-9-1/` (segunda tanda).

**Indicador «disponible» de FreeLLMAPI (corregido).** El catálogo marcaba
FreeLLMAPI como disponible con solo comprobar que existiera el fichero del token.
Con token puesto y **cero claves de proveedor** el router responde y su catálogo
público tiene cientos de modelos, pero toda generación falla: el panel daba por
bueno un router que no puede trabajar. Ese era exactamente el estado de
producción.

Ahora `ia_freellmapi_puede_servir()` (`servidor.py`) distingue tres estados,
porque «no puede servir» y «no he podido comprobarlo» no son lo mismo:

- `sirve` → el router tiene al menos una clave de proveedor (vía
  `flm_admin.proveedores_estado()`)
- `no_sirve` → comprobado, y tiene cero claves
- `desconocido` → no se pudo comprobar (router caído, sin credenciales)

En `desconocido` no se afirma que sirve: la fila del catálogo queda no
disponible con el motivo antecedido de «sin confirmar:». Cache de 5 minutos para
no hacer un login al router por cada catálogo. **9 pruebas nuevas** en
`pruebas_gestion/test_flm_disponible_real.py`, incluida la de integración sobre
`candidatos_fijos()`. **152 pruebas OK en 10 suites.**

**🔴 HALLAZGO CRÍTICO (verificado por mí, no solo por el informe):**
`backup.py` **no copia los datos del router**. Sus listas son
`INCLUIDOS_DATOS` (10 json), `INCLUIDOS_FICHEROS` (8), `INCLUIDOS_CARPETAS`
(js, css, reglamentos, content-sheets, docs, despliegue-pi) e
`INCLUIDOS_SECRETOS = ["ia_groq.key"]` —el único secreto— y `grep freellmapi
backup.py` da **0 resultados**. La documentación anterior
(`DESPLEGUE-FLM-IDENTIDAD-15.16.4`, `INFORME-FREELLMAPI-OUIHEBERG`) afirmaba que
los volcados del router entraban en la copia de SkateDS: **es falso**, y mi
documento unificado lo había copiado sin comprobarlo (ya corregido, §8.0).

Consecuencia: las claves de proveedor viven cifradas en la BD con
`.encryption-key`; perderse ambos las hace **irrecuperables**. Hoy la única copia
es la manual. El arreglo **no es un `cp`**: la BD está viva en modo WAL y copiarla
a lo bruto deja una copia inconsistente; haría falta copia consistente
(`sqlite3 … ".backup"`) más decidir si `freellmapi.token` y `flm_admin.json`
entran como secretos cifrados.

## 5. Lo que queda pendiente de verdad

1. **Reiniciar producción** para que entre el arreglo v15.19.5 (y comprobar
   que en `datos/freellmapi.log` sale **una** sola línea de escucha, en 31415).
2. 🔴 **Incluir los datos del router en `backup.py` con copia CONSISTENTE** de la
   BD en WAL. Es el riesgo real del subsistema.
3. **Desplegar el indicador «disponible»** (código y pruebas listos en local).
4. **Dar de alta un proveedor en el router** (0 claves). Ambas claves propias son
   válidas pero no añaden capacidad; solo el usuario puede hacerlo desde el panel.
5. `prod-v15-8-1/` y `prod-v15-9-1/`: otros 394 MB podables.
6. Restos `datos/freellmapi/*.pre-identidad-20261113` en producción (~24 MB).
7. FASE 2 (LibraryDS) y fases 3-4: no iniciadas, cada una con su autorización.
