# INFORME TÉCNICO — OpenCode en producción mediante puente API

**Proyecto:** SkateDS 15.14.1 · **Alojamiento:** OuiHeberg #75383 · **Fecha:** 11 nov 2026
**Alcance:** investigación y preparación. **NADA se ha desplegado, transferido ni reiniciado.**

> **⚠ Revisión del 11 nov 2026 (estrategia v2 — núcleo modular):** la
> arquitectura de **servicio IA central compartido se descartó**. La solución
> definitiva es el **núcleo común `nucleo_ia`**; OpenCode queda como
> **componente opcional, no asumido en producción de ninguna app** (ver
> `docs/ARQUITECTURA-CONJUNTA-OP-FLM.md`, apartado 6). **La sección 7 de este
> informe queda como referencia técnica del MOTOR OpenCode** para si SkateDS
> decide usarlo en su propio contenedor (Opción A) — nunca como servicio del
> que dependan dos aplicaciones.

---

## 1. La integración OpenCode que existe hoy en SkateDS 15.14.1

Todo está en `servidor.py` y funciona por **cliente CLI**, no por HTTP directo:

| Pieza | Ubicación | Qué hace |
|---|---|---|
| `opencode_binario()` | `servidor.py:2272` | Busca el cliente en el `PATH` (`opencode`, `opencode-cli`) y en `~/Library/Application Support/ai.opencode.desktop/cli/*/opencode-cli` (solo macOS). Sin cliente → **catálogo vacío con motivo**, nunca lista inventada. |
| `_opencode_cli(argv, timeout=25)` | `servidor.py:2294` | Lanza el cliente **sin shell** (`subprocess` directo). Devuelve `(ok, salida, error)`. Timeout 25 s. |
| `descubrir_opencode()` | `servidor.py:2360` | Catálogo con caché de 10 min vía `opencode api GET /api/model`; si sale vacío, `opencode models`. |
| Generación | `servidor.py:8013-8060` | `opencode api POST /api/experimental/generate -d {prompt, model:{id,providerID}}`. Sin streaming: respuesta única `{"data":{"text":"…"}}`. |
| Errores | `OPENCODE_FALLO` / `opencode_caido()` (`:2428`) | Fallo de fuente → TTL de 10 min (no se re-prueba); fallo por modelo → se borra al caducar. Sin cliente → error «no hay cliente de OpenCode». |

**Selección de modelos:** el catálogo trae coste/contexto/estado de la API oficial (`Model.Info`); el orquestador solo descarta los de pago y los caídos.

## 2. API oficial de OpenCode Server

Documentación oficial verificada (`opencode.ai/docs/server`, `opencode.ai/docs/api`):

- `opencode serve` — servidor HTTP **headless** con OpenAPI 3.1.
  - Por defecto: puerto **4096**, `--hostname 127.0.0.1` (solo local), `--cors` opcional.
  - **Autenticación:** `OPENCODE_SERVER_PASSWORD` → HTTP Basic (usuario por defecto `opencode`, configurable con `OPENCODE_SERVER_USERNAME`). Sin contraseña → sin auth.
  - Superficie: 170 operaciones / 498 esquemas, incluido `POST /api/experimental/generate` (el que ya usa SkateDS) y `GET /api/model`.
- **El propio cliente gestiona un servidor:** `opencode api` arranca `opencode serve --service` en 127.0.0.1 si no hay ninguno (comprobado: error «port 49374 already in use by … opencode-cli serve --service»). SkateDS no necesita saber nada de esto.
- **Credenciales:** `opencode auth list` muestra las integraciones «stored» (en este Mac: FreeLLMAPI, Nvidia, Cloudflare, Z.AI, OpenCode Console). El almacenamiento es interno de OpenCode (BD en `~/.local/share/opencode`, tabla `credential`); la configuración de proveedores vive en `~/.config/opencode/opencode.json` (`provider.<x>.options.{baseURL,apiKey}`).

## 3. Viabilidad en el contenedor OuiHeberg

### Evidencias recogidas

| Dato | Evidencia | Estado |
|---|---|---|
| Sin cliente OpenCode en producción | `opencode_binario()` no encontraría nada (no hay `PATH` con `opencode` ni carpeta de escritorio en Linux) | **Comprobado** (código + inspección) |
| Arquitectura del contenedor | `rclone` de `/skateds/bin/` = **ELF x86-64 Linux** y funciona en producción | **Comprobado** |
| Sin shell en el contenedor | `ssh … 'uname'` → **`exec request failed on channel 0`**; solo SFTP (chroot en `/home/container`: `app.py`, `requirements.txt`, `skateds/`) | **Comprobado** |
| Binario Linux actual disponible | `sst/opencode` **v2.2.7** (10 nov 2026): `opencode-linux-x64.tar.gz` **116 MB** comprimido → **246,9 MB** suelto; ELF glibc (`/lib64/ld-linux-x86-64.so.2`, `GLIBC_2.2.5`); contiene `experimental/generate` (7 apariciones) | **Comprobado (descarga y análisis)** |
| El repo antiguo NO sirve | `opencode-ai/opencode` v0.0.55 (jun 2025, 13,7 MB) **no contiene** `experimental/generate` | **Comprobado** |
| El binario NO ejecuta en el Mac | `cannot execute binary file` (esperado: ELF sobre macOS) | **Comprobado** |
| Ejecución real del ELF **dentro** del contenedor | Imposible de probar: no hay shell, y ejecutar requiere reinicio (fase de implantación) | **HIPÓTESIS** |
| Memoria/esc/libc del contenedor | No medibles sin shell. Plan «Python» de OuiHeberg anunciado 4 vCores / 5 GB / 15 GB SSD (anuncio público de la familia de plan; no confirmado para el plan concreto) | **HIPÓTESIS** |

### Prototipo de puente probado EN LOCAL (no es validación de producción)

Se ejecutó `opencode serve --port 49777 --hostname 127.0.0.1` con `OPENCODE_SERVER_PASSWORD`:

1. `GET /api/info` con Basic Auth → **200**; sin auth → **401**. ✅
2. `POST /api/experimental/generate` → 503 inicial (plugins aún activándose) → tras esperar, **502 con `rate_limit` de OpenCode** (cuota gratuita agotada, mensaje oficial con `retryAfterMs`). El puente en sí respondía: el fallo es del proveedor upstream, no del canal. ✅
3. Mismo endpoint hacia `providerID=freellmapi` → **HTTP 200** `{"data":{"text":"puente"}}`. ✅
4. **Camino exacto de SkateDS** (`opencode api POST /api/experimental/generate` sin servidor previo) → **200** `{"data":{"text":"Via"}}`. ✅

## 4. Diseño del puente (dos opciones)

### Opción A — recomendada: subir el binario y usar el camino CLI existente (casi cero cambios)

```
OuiHeberg (contenedor)
  /home/container/skateds/bin/opencode     ← binario Linux 2.2.7 (nuevo, ~247 MB)
        ▲
        │  (sin shell: se sube por SFTP, 0755)
servidor.py → _opencode_cli([binario,"api","POST","/api/experimental/generate",…])
        → el propio `opencode api` levanta su "serve --service" en 127.0.0.1
```

- **Interfaz intacta:** SkateDS ya habla el protocolo correcto; solo falta encontrar el binario.
- **Cambio mínimo:** añadir en `opencode_binario()` la búsqueda en `skateds/bin/opencode` (una rama más de `glob`/`os.path.isfile`). Es cambio de código → **versión nueva (15.14.2) con pruebas y autorización**; no se despliega en esta fase.
- **Autenticación:** interna 127.0.0.1; si se quiere explícita, `OPENCODE_SERVER_PASSWORD` en el arranque y el cliente la resuelve solo.
- **Sin credenciales nuevas:** la config `opencode.json` del contenedor puede apuntar como proveedor a `http://127.0.0.1:31415/v1` (FreeLLMAPI local, ver Parte B) — probado en local: `providerID=freellmapi` → 200.

### Opción B: `opencode serve` como servicio + HTTP desde SkateDS

Requeriría modificar `_opencode_cli` por llamadas HTTP con Basic Auth, gestión de arranque/reintento del proceso, y un mecanismo de supervivencia. Más piezas móviles, mismo efecto. **No se justifica mientras la Opción A funcione** — *⚠ actualización 11 nov:* en la **arquitectura compartida** la Opción B **sí se justifica**, porque el binario vive en el servicio IA y SkateDS solo puede hablar HTTP con él (ver sección 7).

### Opción C (si el binario no ejecuta en el contenedor)

Alternativa gratuita sin el Mac: **nula sin OpenCode**; las alternativas «gratuitas» serían otro servicio gestionado (coste o dependencia nueva). Por eso: si la Opción A falla en la fase de implantación, se documenta incidencia y se decide con datos; **no se descarta OpenCode por el estado actual**.

## 5. Riesgos y mitigaciones

| Riesgo | Mitigación |
|---|---|
| El ELF no corre (libc/permisos) | Primera prueba de implantación = ejecutar `bin/opencode --version` vía un arranque controlado; si falla, se retira el binario y SkateDS queda como hoy (catálogo vacío con motivo). |
| 247 MB de binario | Espacio: `skateds/` ocupa hoy ~111 MB; el plan anunciado da margen. Verificar con `df` antes (hoy no medible sin shell). |
| ~250 MB de RAM en serve | Medido en Mac (`opencode serve` RSS 250 MB). Con 5 GB anunciados, holgado; verificar en primera puesta en marcha. |
| Cuota gratuita OpenCode (`rate_limit`) | El orquestador ya trata el error (pausa `cuota`, 60 s) y hace fallback al resto de fuentes. |
| Credenciales expuestas | El binario corre en loopback; `skateds/bin/` no está en `NUNCA_SERVIR` pero no contiene secretos; la config con claves va en `datos/` (0600, en `NUNCA_SERVIR`). |
| Sesiones/historial de OpenCode | Se conservan en `~/.local/share/opencode` del **Mac**; en el contenedor sería una instancia NUEVA (BD nueva). Migrar la BD (≈24 MB del `opencode-.db` activo) es opcional y solo si se decide. |

## 6. Conclusión de la Parte A

- **Viable de forma creíble con coste cero:** binario oficial 2.2.7 para Linux x86-64 + camino CLI existente + proveedor local FreeLLMAPI. Todo el camino cliente→API está **probado en local**.
- **Lo que falta:** ejecutar el ELF dentro del contenedor (requiere subida + reinicio autorizados) y medir recursos reales. Es la **fase 2** del plan de implantación.
- *⚠ Esta conclusión describe la Opción A (todo dentro de #75383). Para la arquitectura común, ver sección 7.*

## 7. OpenCode en la arquitectura común (revisión 11 nov 2026)

Incorpora el requisito: **una sola instalación** de OpenCode compartida por SkateDS, LibraryDS y futuros proyectos, en un entorno **independiente** de los procesos de ambas apps.

| Punto (Fase 0 del usuario) | Respuesta para OpenCode |
|---|---|
| **Dónde reside** | **Servicio IA único** (plan Node.js de OuiHeberg): `bin/opencode` (246,9 MB, ELF x86-64 glibc) + `opencode serve` en el puerto asignado **P2**, supervisados por el mismo wrapper que FreeLLMAPI. Alternativa coste 0: `skateds/bin/opencode` dentro de #75383 con el camino CLI actual (aislamiento degradado). |
| **Cómo se inicia/mantiene** | OuiPanel reinicia el proceso si cae (auto-restart documentado); el wrapper relanza `opencode serve` si muere; logs y CRON del panel. El propio cliente CLI local ya demostró que autogestiona `serve --service` — en el servicio IA se lanza directo. |
| **Cómo acceden las apps** | **HTTP con Basic Auth (`OPENCODE_SERVER_PASSWORD`) sobre TLS** (`https://oc.<dominio>/api/experimental/generate` y `/api/model`), vía Proxy Manager del servicio IA. SkateDS necesita un cliente HTTP para esos dos endpoints (cambio en `servidor.py` → versión nueva autorizada); la búsqueda local `skateds/bin/opencode` se conserva como fallback de la Opción A. **No se asume `127.0.0.1` compartido** (servidores distintos; IP/puerto asignado es el mecanismo documentado). |
| **Separación credenciales/cuotas/peticiones** | Sesiones/credenciales de OpenCode residen en el servicio IA (`~/.local/share/opencode` de esa instancia): **una BD nueva por proyecto no comparte la del Mac**; cada app solo guarda su URL + la contraseña Basic (0600). La **cuota gratuita de OpenCode (`rate_limit`, 502 con `retryAfterMs`) es compartida** entre todos los clientes del servicio IA → la pausa por clase `cuota` (60 s) de cada app la absorbe; posible reparto por app como mejora. |
| **Si se reinicia una app** | Con el servicio IA aparte: reiniciar SkateDS/LibraryDS no afecta a OpenCode ni a la otra app. Al reiniciar el servicio IA, SkateDS cae en fallback automático (probado: OpenCode→Vireonix→FreeLLMAPI); LibraryDS, en su diseño de fallback (fase propia). |
| **¿Sin pagar?** | **No** para entorno independiente: un plan de app de OuiHeberg ejecuta una sola aplicación; el binario y `serve` en el servicio IA cuestan **$3,47/mes** (Node Alpha, junto a FLM). Coste 0 solo colocándolo dentro de #75383 (Opción A, aislamiento degradado). |

**Consecuencias de diseño (recogidas en el plan de implantación):**
- Fase 2 del plan: binario + `serve` en el **servicio IA** (no en SkateDS) → `app.py` de SkateDS **no se toca**.
- Fase 3 del plan: `servidor.py` gana un cliente HTTP (la antigua Opción B) → versión nueva con autorización y pruebas; rollback = restaurar `servidor.py` + `config.json`.
- Riesgos de la sección 5 se trasladan al servicio IA: ejecución del ELF (glibc del plan Node, a comprobar en Fase 1), 250 MB de RAM y 247 MB de disco (holgados en 5 GB/15 GB), y cuota `rate_limit` compartida entre apps.
