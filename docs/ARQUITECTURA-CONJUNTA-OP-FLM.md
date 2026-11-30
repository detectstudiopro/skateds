# ARQUITECTURA — Núcleo IA común modular (coste 0, sin servidor central)

**Fecha:** 11 nov 2026 · Estado: **v2 — estrategia acordada: IA Universal modular, independiente y de coste adicional cero** · Nada desplegado en producción.

> Sustituye a la v1 (servicio IA central compartido): **descartada**. OuiHeberg
> cobra por cada entorno y ejecuta una aplicación por plan, así que un servidor
> central implicaba coste mensual y dependencia de ejecución entre proyectos.
> La solución definitiva es **código común reutilizable**, no infraestructura.

---

## 1. Decisión arquitectónica definitiva

| # | Requisito | Cómo se cumple |
|---|---|---|
| R1 | Una única implementación maestra del código común | Repositorio local **`~/NucleoIA`** (fuente maestra, git, versión `0.1.0`) |
| R2 | SkateDS y LibraryDS independientes | Cada una ejecuta **su propia copia** del núcleo dentro de su propio servicio; cero dependencia de ejecución mutua |
| R3 | Coste adicional **0 €** siempre | Sin servidores, VPS, hosting ni servicios nuevos: el núcleo es un paquete Python de biblioteca estándar que se ejecuta dentro de cada app |
| R4 | Sin dependencia entre aplicaciones | No hay servidor central; nada obliga a que otra app esté en marcha; **no se asume localhost, almacenamiento ni red compartidos** |
| R5 | Reutilización versionada y actualizable | `herramientas/importar_en.py` copia versionada con manifiesto SHA-256; actualización por proyecto, nunca obligatoria en cadena |
| R6 | Credenciales/datos/historiales aislados | Cada app custodia sus claves (0600), sus datos y sus registros; el núcleo **no contiene secretos** y prohíbe copiarlos entre apps |
| R7 | Ampliable a proyectos nuevos | Proyecto nuevo = ejecutar el incorporador + su configuración; sin infraestructura nueva |
| R8 | Sin Mac encendido | El núcleo corre en los servidores de OuiHeberg dentro de cada app (como hoy SkateDS); el Mac sólo hace desarrollo |

## 2. Diagrama

```
        FUENTE MAESTRA (código, no servicio)                copia verificable
   ┌──────────────────────────────────────────┐        ┌──────────────────────┐
   │ ~/NucleoIA (git local, v0.1.0)           │        │ nucleo_ia/  (+ manifi.│
   │  nucleo_ia/  + tests (40) + CAMBIOS.md    │───────▶│  _origen.json con     │
   │  herramientas/importar_en.py             │        │  versión y SHA-256)   │
   └──────────────────────────────────────────┘        └──────────┬───────────┘
                                                         copia por proyecto
                        ┌────────────────────────────────┴────────────────────┐
                        ▼                                  ▼                  ▼
   ┌─────────────────────────────────┐  ┌──────────────────────────┐  ┌────────────────┐
   │ SkateDS (#75383)                │  │ LibraryDS (#75382)       │  │ futuro proyecto│
   │ su config · sus claves 0600     │  │ su config · sus claves   │  │ (su servicio)  │
   │ su ejecución · sus datos        │  │ su ejecución · sus datos │  │                │
   │ su copia de nucleo_ia (0.1.0+)  │  │ su copia de nucleo_ia    │  │                │
   └──────────────┬──────────────────┘  └────────────┬─────────────┘  └───────┬────────┘
                  │                                  │                        │
                  ▼                                  ▼                        ▼
        proveedores externos (cada app habla con los suyos con SUS claves; sin loopback compartido)
```

**Núcleo = paquete Python `nucleo_ia`** (biblioteca estándar, sin red, sin
secretos, sin estado compartido). **No es un proceso ni un servicio**: no hay
nada que reiniciar, nada que compartir y ningún punto único de fallo.

## 3. Ubicación del núcleo y mecanismo de incorporación (decisión)

- **Fuente maestra:** `/Users/albertruiz/NucleoIA/` — fuera de ambos proyectos,
  para que no dependa de la estructura interna de ninguna app. Git propio con
  etiqueta `v0.1.0`, `CAMBIOS.md` y `README.md`.
- **Incorporación reproducible:** `python3 herramientas/importar_en.py DESTINO`
  → copia `nucleo_ia/` y escribe `_origen.json` (versión, fecha, SHA-256 de
  cada fichero). Verificación posterior en un comando (hecho: 11 ficheros,
  descuadres 0 en SkateDS).
- **En tiempo de ejecución no hay vínculo:** la app importa su propia copia
  (`import nucleo_ia` local). Se puede borrar el repo maestro y las apps
  siguen funcionando.
- **Protocolo de mejora:** mejorar maestro → sus pruebas → versión nueva +
  tag + `CAMBIOS.md` → cada proyecto incorpora cuando le toque. Ninguna
  actualización obliga a actualizar a las demás.

## 4. Qué contiene la 0.1.0 (ya construido y probado)

Extracción **fiel** de lo que SkateDS 15.14.1 ya ejecuta en producción, desacoplado de su configuración:

| Módulo | Origen verificado | Pruebas |
|---|---|---|
| `pausas` (clasificar HTTP, cortacircuitos, persistencia 0600) | `servidor.py` IA_PAUSAS_*, ia_anotar_*, ia_estado_* | 8 |
| `orquestador` (puntuar, seleccionar, consolidar) | `servidor.py` orquestador_* | 8 |
| `catalogo` (capacidad, disponibilidad con motivos) | `servidor.py` ia_capacidad, catalogo_modelos | 7 |
| `registro` (JSONL, resumen con secretos tapados) | `servidor.py` uso_registrar, _SECRETOS | 6 |
| `cuotas` (ventanas min/hora/día) | `servidor.py` ia_limite_* | 4 |
| `claves` (0600 por aplicación) | patrón `datos/*.key` (SkateDS) y `config_ia.json` (LibraryDS) | 3 |
| `adaptadores` (interfaz, OpenAI-compatible, OpenCode CLI opcional) | `servidor.py` + `LibraryDS/backend/correccion_ia.py` (UA de Groq) | 4+ |

**Total: 40 pruebas en verde** (`python3 -m unittest discover -s tests -v`),
sin pytest, sin red. **La copia ya está incorporada en SkateDS** (`nucleo_ia/`
en la raíz, inerte hasta la Fase 1 de integración). LibraryDS: incorporación en
su fase propia (hoy no se toca).

## 5. Independencia — cómo se responden los puntos planteados

1. **Dónde residen los servicios compartidos:** NO residen; no hay servicios
   compartidos. El código compartido reside en la fuente maestra y **se ejecuta
   dentro de cada aplicación**.
2. **Cómo se iniciarían:** cada app lo arranca con su propio proceso (SkateDS
   ya lo hace hoy con `app.py` → `servidor.py`; LibraryDS con Gunicorn). Nada
   nuevo que arrancar ni mantener.
3. **Cómo acceden:** cada app llama con su propio código a los proveedores
   externos usando sus propias claves. Entre sí, **no se comunican** — no hace
   falta, no se asume red ni loopback compartidos.
4. **Separación credenciales/cuotas/peticiones:** total por construcción:
   almacén de claves 0600 por app (`claves.AlmacenClaves(dir_app)`), cuotas y
   registro por app (`Conteo`, `RegistroUso` con su propia ruta), datos e
   historiales propios. El paquete **no contiene** ninguna credencial y no
   copia secretos entre apps (regla explícita en el diseño).
5. **Si se reinicia una app:** sólo cae esa app. Las demás ni se enteran
   (cero dependencia de ejecución). Ningún motor compartido puede caer con ella.
6. **¿Sin pagar?** Sí: **coste 0** verificado — el núcleo usa solo biblioteca
   estándar, no contrata nada y no exige infraestructura nueva.

## 6. OpenCode y FreeLLMAPI — reutilización sin dependencias (punto 6)

Clasificación exigida:

| Categoría | Pieza | Papel en la estrategia |
|---|---|---|
| **Componentes de desarrollo** | cliente/binario OpenCode, app Electron de FreeLLMAPI (Mac) | Opcionales, no requisito de producción |
| **Motores y servicios de ejecución** | servidor Node de FreeLLMAPI, `opencode serve` | **Son de cada aplicación** si esa app decide usarlos: p. ej. SkateDS puede seguir con su FreeLLMAPI local en `127.0.0.1:31415` (su proceso, su contenedor, coste 0) — estudio ya hecho en `INFORME-FREELLMAPI-OUIHEBERG.md`. **LibraryDS no depende de él** ni al revés |
| **Gestor de proveedores / claves** | `nucleo_ia.claves` + adaptadores | **Común** (núcleo), implementado una vez |
| **Orquestador** | `nucleo_ia.orquestador` + `catalogo` + `pausas` | **Común** (núcleo) |
| **Adaptadores por app** | `OpenAICompat` (Groq, Vireonix, FreeLLMAPI…), `OpenCodeCLI` | **Común** (núcleo); el adaptador de OpenCode es **opcional y no forma parte de la producción por defecto** (decisión explícita) |

Reglas: (a) no se instala dos veces un **componente de código** — se copia el
núcleo; (b) los **motores** son por aplicación si los necesita, nunca un
servicio del que dependan dos apps; (c) el núcleo **no** obliga a ningún motor:
funciona sólo con API externas (como ya hace LibraryDS con Groq hoy).

## 7. Estado real aprovechado (sin re-investigar)

- **SkateDS 15.14.1:** producción intacta (HTTP 200, Groq activo). Su código IA
  es la **base extraída** al núcleo: no se duplica lógica, se sustituye por
  import en la Fase 1 (con pruebas de paridad).
- **LibraryDS:** ya tiene `backend/correccion_ia.py` (fallback Vireonix→Groq con
  validación estricta) y `backend/clave_nvidia.py` — implementación propia
  paralela hoy. Será la **segunda consumidora** del núcleo en su fase: misma
  gestión, sus claves, sus datos.
- **Trabajos previos reutilizados:** informes de FreeLLMAPI y OpenCode siguen
  válidos como conocimiento del motor (sección 6), el plan de despliegue de
  15.14.1 y sus copias verificadas.
- **Nada de producción tocado en esta fase:** 0 ficheros desplegados, 0
  reinicios, 0 servicios contratados.

## 8. Criterios de aceptación (estado)

| # | Criterio | Estado |
|---|---|---|
| 1 | SkateDS funciona independientemente | ✅ (hoy sin cambios) · Fase 1 lo mantiene |
| 2 | LibraryDS funciona independientemente | ✅ (sin tocarla) |
| 3 | Ambas usan la misma implementación maestra | 🟡 maestro creado y probado; incorporado a SkateDS (inerte); LibraryDS en su fase |
| 4 | Mejoras incorporables sin rehacer código | ✅ (`importar_en.py` + manifiesto, probado) |
| 5 | Proyecto nuevo sin infraestructura nueva | ✅ (un comando) |
| 6 | Sin dependencia de ejecución entre apps | ✅ por diseño (no hay servicios compartidos) |
| 7 | Sin Mac encendido | ✅ (el núcleo corre en el servidor de cada app) |
| 8 | Coste adicional 0 | ✅ (0 €, sin nada contratado) |
| 9 | Credenciales/datos/historiales aislados | ✅ por diseño; verificado en pruebas (claves 0600 por app, registro sin secretos) |

## 9. Plan por fases y pruebas

Ver **`docs/PLAN-IMPLANTACION-OP-FLM.md`** (v2): Fase 0 completada (núcleo
0.1.0 + 40 pruebas), Fase 1 integración en SkateDS (versión nueva con
autorización), Fase 2 integración en LibraryDS (proyecto aparte), Fase 3 mejora
continua del maestro, Fase 4 motores por aplicación (FreeLLMAPI/OpenCode,
opcional). **Nada se despliega sin autorización expresa.**
