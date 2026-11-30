# PLAN DE IMPLANTACIÓN — Núcleo IA común modular (coste 0, sin servidor central)

**Fecha:** 11 nov 2026 · **Coste adicional: 0 €** · v2 (sustituye al plan de servicio central).
Documento base: `docs/ARQUITECTURA-CONJUNTA-OP-FLM.md`. Cada fase que toque código de una aplicación requiere **su autorización expresa** y su versión correspondiente. **Producción: intacta.**

---

## FASE 0 — Estado real, ubicación del núcleo y prueba del mecanismo ✅ COMPLETADA

| Paso | Resultado |
|---|---|
| 0.1 Revisar estado real de repositorios y versiones | SkateDS 15.14.1 en producción (HTTP 200); LibraryDS 3.x en su servicio; copias verificadas existentes sin tocar |
| 0.2 Localizar componentes reutilizables | SkateDS: pausas/orquestador/catálogo/registro/cuotas/claves en `servidor.py`. LibraryDS: `correccion_ia.py`, `clave_nvidia.py` (implementación propia paralela) |
| 0.3 Comprobar modificaciones previas y pendientes | Cola e INC-* al día; INC-008 resuelta; ninguna modificación pendiente aplicada |
| 0.4 **Decisión de ubicación** | Fuente maestra en **`~/NucleoIA`** (neutral, fuera de ambas apps), git con `v0.1.0` |
| 0.5 **Construir el núcleo** | `nucleo_ia` 0.1.0: 8 módulos + incorporador versionado |
| 0.6 Pruebas | **40 tests en verde** (sin red, sin secretos, con reloj inyectable) |
| 0.7 Mecanismo de incorporación | `importar_en.py` ejecutado contra SkateDS: 11 ficheros, `_origen.json` con SHA-256, **0 descuadres** |

**Coste: 0 €. Producción: no tocada.**

---

## FASE 1 — Integración en SkateDS ✅ COMPLETADA EN LOCAL (v15.14.2 preparada, SIN desplegar)

**Objetivo:** SkateDS use **la misma implementación maestra** (`nucleo_ia`) en vez de sus copias internas, con **paridad de comportamiento exacta**.

| Paso | Detalle |
|---|---|
| 1.1 Copia del núcleo | ya en `nucleo_ia/` (0.1.0, manifiesto verificado). Al desplegar: incluir `nucleo_ia/` en el paquete junto a `servidor.py` (destino `skateds/nucleo_ia/`; **no** entra en SHA256SUMS de los 9 — paquete aparte con su propio manifiesto) |
| 1.2 **Pruebas de paridad (obligatorias, locales)** | `servidor.py` pasa a delegar en `nucleo_ia` en tramos acotados: (a) `ia_clasificar_http`/pausas → `GestorPausas`, (b) `orquestador_*` → funciones del núcleo con la tabla de tareas de SkateDS fusionada (`tareas_con_contexto(montaje=4096, coreografia=4096, consolidacion=8192, reglamento=16384)` — **obligatorio** para no cambiar el orden actual), (c) `uso_registrar` → `RegistroUso`, (d) `ia_capacidad`/filtro → `catalogo`. Paridad: mismas selecciones, mismas pausas, mismos JSONL (comprobación A/B sobre catálogos y errores fijados) |
| 1.3 Prueba de regresión | `herramientas/verificar.py` + arranque local de `servidor.py` + cadena `auto` simulada |
| 1.4 Versión | **15.14.2** (regla X.1.1 con sufijo), CHANGELOG + `docs/MAPA-DESPLEGUE-15.14.2.md` con destinos: `servidor.py`, `nucleo_ia/` |
| 1.5 Copia previa | SFTP de `servidor.py` + 9 ficheros actuales → `/tmp/backup-remoto-f1-<fecha>` + `backups_locales/` con SHA-256. Copia de Drive intacta |
| 1.6 Despliegue y reinicio | **Sólo con autorización expresa; el reinicio lo hace el usuario desde OuiPanel** |

**Rollback:** restaurar `servidor.py` + `config.json` desde la copia y borrar `nucleo_ia/` + reinicio → v15.14.1 exacta (el núcleo es aditivo; sin él nada cambia).

---

## FASE 2 — Integración en LibraryDS (proyecto aparte, su propia autorización)

**Hoy no se toca LibraryDS.** Cuando se apruebe:

1. Incorporar el núcleo con `importar_en.py /Users/albertruiz/LibraryDS` (y en despliegue, `LibraryDS/nucleo_ia/`).
2. Reescribir `backend/correccion_ia.py` sobre `nucleo_ia.adaptadores.OpenAICompat` (mismo fallback Vireonix→Groq, misma validación estricta de JSON, mismos timeouts) y `backend/clave_nvidia.py` sobre `nucleo_ia.claves` — **una sola implementación** de gestor de claves y adaptadores.
3. Límites y registro propios de LibraryDS (`Conteo`, `RegistroUso` con su ruta).
4. Pruebas L1-L6 (abajo) + su versión correspondiente.

Sin duplicados, sin servicios nuevos, sin tocar SkateDS.

---

## FASE 3 — Mejora continua del maestro (rutina)

1. Mejora en `~/NucleoIA` (primero el maestro).
2. `python3 -m unittest discover -s tests -v` en verde.
3. `CAMBIOS.md` + bump de `VERSION` + tag.
4. Cada proyecto la incorpora **por separado**, con su prueba de paridad y su versión: **ninguna actualización obliga a actualizar a las demás.**
5. Verificación de divergencias: `python3 -c` de manifiestos (SHA-256) o script `herramientas/verificar_origen.py` en el maestro.

---

## FASE 4 — Motores por aplicación (opcional, coste 0, sin dependencias)

Sólo si alguna app lo decide, usando el estudio ya realizado (no se re-investiga):

- **FreeLLMAPI en SkateDS** (como decidiera el usuario): servidor Node en **su propio** contenedor (`127.0.0.1:31415`, config ya apuntando allí), lanzado con `Popen`+`try/except` desde `app.py` → proceso propio, LibraryDS no depende de él. Referencia: `INFORME-FREELLMAPI-OUIHEBERG.md` (secciones 1-5). Requiere verificar Node/glibc/segundo proceso (diagnóstico en Consola) y autorización.
- **OpenCode en SkateDS:** opcional y **no asumido en producción**; si se quiere, la Opción A estudiada (binario en `skateds/bin/` + camino CLI existente) con su versión autorizada. Referencia: `INFORME-OPENCODE-PUENTE-API.md`.
- **LibraryDS:** no instala ninguno de los dos por defecto; el núcleo funciona con API externas (como hoy con Groq). Si algún día quiere su propia FreeLLMAPI, será en **su** contenedor, decidiéndolo ella.

En ningún caso un motor de una app es servicio de otra.

---

## Archivos exactos (por fase)

| Fichero | Acción | Fase | Autorización |
|---|---|---|---|
| `~/NucleoIA/**` (maestro) | desarrollo local libre | 0/3 | no (no es producción) |
| `MusicDetectStudio/nucleo_ia/` | ya incorporado (inerte) | 0 | no (local, no se despliega) |
| `MusicDetectStudio/servidor.py` | delegar en `nucleo_ia` (paridad) | 1 | **sí** (versión 15.14.2) |
| `skateds/nucleo_ia/` (producción) | añadir en el paquete | 1 | sí (despliegue) |
| `LibraryDS/backend/correccion_ia.py`, `clave_nvidia.py`, `LibraryDS/nucleo_ia/` | reescribir sobre el núcleo | 2 | sí (proyecto LibraryDS) |
| Los 9 ficheros de 15.14.1, `datos/`, `app.py`, `bin/`, Drive | **intocables** salvo plan explícito | — | — |

## Costes

| Concepto | Coste |
|---|---|
| Núcleo (código + pruebas + incorporador) | **0 €** (ya construido) |
| Infraestructura adicional | **0 €** (no se contrata nada) |
| Integraciones futuras | 0 € (sólo código y pruebas) |

## Pruebas

### Del núcleo (ejecutadas, 47 ✅)
pausas (9), orquestador (10), catálogo (12), registro (6), cuotas (4), claves (3), adaptadores (6) — `cd ~/NucleoIA && python3 -m unittest discover -s tests -v`. (Las de claves van dentro de `test_adaptadores`: 3 + 3.)

### SkateDS — Fase 1 (P1-P8): resultado real

| # | Prueba | Esperado | Resultado |
|---|---|---|---|
| P1 | Paridad de pausas: mismos fallos → mismos estados/pausas que 15.14.1 | idéntico | ✅ arnés A/B (secuencia de 9 fallos, no re-arma, éxito, recarga, 0600) |
| P2 | Paridad de orquestador: mismo catálogo fijo → mismo orden `auto` | idéntico (tabla de tareas fusionada) | ✅ 13 tareas, puntuación elemento a elemento y cadena completa |
| P3 | Paridad de registro: misma operación → misma forma de línea JSONL | idéntico | ✅ mismos campos, mismos secretos tapados, mismo retorno |
| P4 | Paridad de catálogo: mismos `disponible`/`motivo` | idéntico | ✅ 7 escenarios (descubiertos, fijos, caídos, apagadas, pausas, OpenCode caído, mixto) |
| P5 | `herramientas/verificar.py` + arranque local | sin errores | ✅ suites IA/orquestador en verde (orquestador 44/44, IA 33/33); arranque local HTTP 200, versión 15.14.2 |
| P6 | Manifiesto de producción: `nucleo_ia/_origen.json` = maestro 0.1.1 | 0 descuadres | ✅ 11 ficheros, 0 descuadres (pendiente de subir a producción con el despliegue) |
| P7 | Despliegue autorizado + reinicio del usuario → HTTP 200, sin regresión | OK | ⏸ **PENDIENTE DE TU AUTORIZACIÓN** (nada transferido) |
| P8 | Rollback probado en local | v15.14.1 arranca igual | ✅ 15.14.1 del backup arranca HTTP 200, HTML idéntico salvo versión |

**Arnés:** `pruebas_paridad/paridad_15_14_2.py` → `pruebas_paridad/informe_paridad_15_14_2.json`
(8 comprobaciones, 0 discrepancias). Dos falsos positos iniciales se investigaron
hasta su causa y eran del propio arnés, no de la integración.

### LibraryDS — Fase 2 (L1-L6)

| # | Prueba | Esperado |
|---|---|---|
| L1 | `correccion_ia` vía núcleo: Vireonix→Groq con validación estricta | mismo comportamiento que hoy |
| L2 | Fallo total de proveedores → motores locales siguen (no se cuelga) | degradación limpia |
| L3 | Claves sólo en `LibraryDS` (0600), jamás leídas/copiadas por SkateDS | aislamiento |
| L4 | Reiniciar LibraryDS → SkateDS sin efectos (y al revés) | independencia |
| L5 | Registro propio de LibraryDS sin secretos | verificado |
| L6 | `importar_en.py` + manifiesto en LibraryDS | 0 descuadres |

## Respuesta a la pregunta de coste e independencia

- **Coste adicional 0 €:** ✅ — la solución es código; no se contrata nada.
- **Sin servidor central:** ✅ — no existe punto único de fallo ni dependencia de ejecución; ninguna app necesita a la otra ni al Mac.
- **Una sola implementación maestra:** ✅ — `~/NucleoIA` v0.1.1 (47 pruebas), incorporada a SkateDS con manifiesto SHA-256 sin descuadres.
- **Fase 1 (SkateDS) completada en local:** v15.14.2 preparada con paridad verificada; **pendiente de tu aprobación para desplegar**. Fase 2 (LibraryDS) se planificará con su propio proyecto/autorizización.
