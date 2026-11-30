# Informe — IA musical local, gratuita y automática para SkateDS

**Fecha:** 26/10/2026 · **Versión SkateDS inspeccionada:** 9.12.4 (sin cambios)
**Alcance:** solo investigación. **No se ha modificado código, ni descargado modelos, ni instalado motores, ni creado cuentas.**
**Entorno conocido:** SkateDS servido desde Home Assistant OS en Raspberry Pi; MacBook Air Intel x86_64, 8 GB RAM, macOS 14.

Leyenda: 📄 = documentado en fuente oficial · 👁 = evidencia del propio repositorio SkateDS · ❓ = hipótesis razonada, pendiente de prueba

---

## 1. Conclusiones en una línea

**Hoy no existe una solución que cumpla a la vez**: canciones completas con voz + coste cero recurrente + preparación 100 % automática sin avisos del sistema operativo + viable en el MacBook Air Intel de 8 GB. Lo más cercano es **ACE-Step 1.5 (MIT)** en un ordenador **con GPU adecuada**, con SkateDS en la Raspberry Pi y un motor auxiliar en el equipo del usuario. En el Mac Intel actual la generación de canciones completas **no es viable** (CPU oficialmente «solo para pruebas», 8 GB de RAM insuficientes).

---

## 2. Estado actual de SkateDS que sustenta esta propuesta 👁

- **Separación de voz/instrumental ya funciona EN EL NAVEGADOR** (`js/motores/separacion.js`): ONNX Runtime Web (WebGPU/WASM), modelo de **~53 MB** descargado al primer uso, cacheado en Cache Storage, con verificación de integridad, progreso y reintentos. Es el precedente exacto del patrón UX pedido; un motor musical completo es ~200× más grande y **no existe versión navegador** de ninguno de los candidatos.
- **Compositor musical**: síntesis local determinista (sin conexión) + caja de audio IA externa (Stability, solo admin, inerte sin clave). Esta investigación no toca esa integración.
- **Ruta de cómputo J16** (`/api/computo/analisis`): el Pi ejecuta análisis pesado con Node. La Raspberry **no debe** ejecutar el modelo musical (10 GB de modelos + inferencia, sin GPU).
- Servidor `ThreadingHTTPServer`, sesiones por cookie con `usuario_id` estable, i18n en 4 idiomas, sin commits git (backups `.bak` + `backup.py`).

---

## 3. Alternativas investigadas

### 3.1 ACE-Step 1.5 — candidato principal 📄
`github.com/ace-step/ACE-Step-1.5` · `huggingface.co/ACE-Step/Ace-Step1.5` (85 k descargas/mes) · docs INSTALL.md, BENCHMARK.md, GPU_COMPATIBILITY.md

| Aspecto | Dato |
|---|---|
| Licencia código **y pesos** | **MIT**. «Commercial-Ready»: entrenado con música licenciada, sin copyright y datos sintéticos |
| Canciones completas con voz | ✅ 10 s – 10 min, estéreo 48 kHz; LM planifica letra/estructura (50+ idiomas); instrumental ✅ |
| Requisitos oficiales | Python 3.11–3.12 · **~10 GB de modelos** (VAE + Qwen3-Embedding-0.6B + DiT turbo 2B + LM 1.7B) · GPU: ≥4 GB VRAM (DiT-only, INT8+offload), ≥6 GB (LM+DiT) |
| Backends | CUDA (NVIDIA) recomendado · **MPS = solo Apple Silicon** · ROCm · Intel XPU (probado por el equipo en iGPU Ultra 9 285H) · **CPU: «Slow, for testing only»** (BENCHMARK.md) |
| Paquetes portátiles oficiales | Windows: **solo NVIDIA CUDA 12.8** · macOS: **solo Apple Silicon** (MLX) → para Mac Intel o Windows sin NVIDIA hay que montar el entorno (uv/venv) |
| CPU, datos reales (terceros, issues) | #840: el **timeout por defecto de 600 s mata la generación en CPU** (variable `ACESTEP_GENERATION_TIMEOUT` como parche) · #42: «20+ minutos en CPU aún es increíble» · #77 (v1): 600 s/iteración · mantenedor: CPU «no se espera que tenga velocidad usable» |
| Velocidad con GPU | <2 s/canción (A100), <10 s (RTX 3090) 📄 |
| Servicio/API incluido | `acestep-api` (REST en 127.0.0.1:8001) con **API key de autenticación** integrada 📄 |
| Internet tras descargar | No: los modelos quedan en local (checksums LFS de Hugging Face; reanudación de descargas parciales) 📄 |

### 3.2 DiffRhythm (ASLP-lab) 📄
Canciones completas **con voz** (1:35 base / 4:45 full), 44,1 kHz. Código + pesos DiT **Apache 2.0**, pero el **VAE usa la Stability Community License** (no comercial, o comercial <1 M$ con registro) → licencia parcial. Exige **≥8 GB de VRAM** (`--chunked`), `espeak-ng` como dependencia del sistema, venv/conda y scripts. macOS soportado (brew). **En el Mac Intel de 8 GB es directamente imposible** (la RAM total es menor que la VRAM exigida). En GPU: rápido (~10 s por canción completa según su paper).

### 3.3 YuE / YuE2 📄
Voces de gran calidad en canciones completas. YuE v1: Apache 2.0 (código y pesos), pero **24 GB de VRAM**, 11,6 GB de pesos. YuE2 (2026): código Apache 2.0, **pesos CC BY-NC 4.0** (las empresas necesitan licencia; creadores individuales pueden monetizar), Linux + NVIDIA 24 GB (71 s por canción de 3,6 min en RTX 4090). → Descartado: hardware y licencia.

### 3.4 Generación en el navegador (WebGPU/WASM) 📄
- **MusicGen Web** (Xenova/musicgen-small, transformers.js/ONNX): el referente real. ~656 MB de descarga, **solo WASM/CPU (WebGPU roto para este modelo, issue transformers.js #1308)**, clips de 30 s máx., **sin voz, solo instrumental**, lentísimo (recomiendan clips de 3–5 s) y **pesos CC-BY-NC-4.0 (no comercial)**. No cumple ninguno de los ejes clave.
- **No existe hoy ningún modelo de canciones completas con voz ejecutable en navegador** (revisión de MusicGen Web, Stable Audio Open, ACE-Step, DiffRhythm, YuE: ninguno tiene port ONNX/WebGPU ni lo anuncia). Los tamaños (≥650 MB MusicGen; ~10 GB ACE-Step) y los límites de Cache Storage/memoria hacen inviable la ruta directa.
- 📄 Conclusión: la vía «todo en el navegador» no está disponible en 2026 para el requisito pedido.

### 3.5 Stable Audio Open 1.0 📄
Hasta **47 s**, **sin voz**, 44,1 kHz, Stability Community License (no comercial; comercial <1 M$ con registro). → No cumple (duración, sin voz, licencia).

### 3.6 Otros
- **Riffusion v1** (2023): espectrogramas, loops cortos, sin voz; obsoleto frente a los anteriores. No evaluado en profundidad.
- **acemusic.ai**: demo cloud gratuita de ACE-Step — **excluida por el encargo** (dependencia de demo cloud).
- **Jukebox (OpenAI)**: licencia no comercial, lentísimo. Descartado.

---

## 4. Tabla comparativa

| | ACE-Step 1.5 | DiffRhythm | YuE2 | MusicGen (navegador) | Stable Audio Open |
|---|---|---|---|---|---|
| Licencia código | MIT ✅ | Apache ✅ | Apache ✅ | MIT ✅ | Stability Comm. ⚠️ |
| Licencia pesos | **MIT ✅** | Apache, **VAE Community ⚠️** | **CC-BY-NC ⚠️** (empresas) | **CC-BY-NC ❌** | Community ⚠️ |
| Canción completa con voz | ✅ hasta 10 min | ✅ hasta 4:45 | ✅ hasta ~5 min | ❌ (30 s, sin voz) | ❌ (47 s, sin voz) |
| Coste recurrente | 0 € | 0 € | 0 € | 0 € | 0 € |
| GPU mínima | ≥4 GB VRAM (DiT-only) | ≥8 GB VRAM | 24 GB | no (WASM) | GPU modesta |
| Mac Intel 8 GB | ❌ CPU «testing only» | ❌ imposible | ❌ imposible | ⚠️ demo no comercial | ⚠️ 47 s sin voz |
| Descarga inicial | ~10 GB | ~6–8 GB ❓ | ~11 GB | ~0,65 GB | ~2 GB ❓ |
| Instalación sin terminal | ❌ (uv/git o bundle propio) | ❌ | ❌ | ✅ | ❌ |
| Necesita Internet después | No | No | No | No (tras cachear) | No |

---

## 5. ¿Qué es «automático» y qué no puede serlo? 📄

1. **Descarga y preparación de modelos**: totalmente automatizable dentro de un motor auxiliar (progreso, verificación de hashes LFS de Hugging Face, reanudación, espacio en disco, reintentos). El propio ACE-Step ya lo hace («models are downloaded automatically on first run») y SkateDS ya lo hace en navegador para la separación (53 MB) 👁.
2. **Instalación del motor auxiliar**: aquí no hay truco posible:
   - **macOS 14+**: las apps sin firmar/notarizar no se abren con doble clic; macOS moderno exige **Ajustes → Privacidad y seguridad → «Abrir igualmente»** (el control-clic fue eliminado en Sequoia). La notarización requiere **Apple Developer Program, 99 $/año** (coste recurrente real). Alternativa gratuita: firma ad-hoc (sin «dañado», pero con aviso y paso manual).
   - **Windows**: SmartScreen avisa de apps sin certificado (pago) → «Más información → Ejecutar igualmente».
   - **Linux**: tarball/AppImage sin fricción de firma.
   - El paquete portátil oficial de ACE-Step **no cubre** Mac Intel (es Apple Silicon/MLX) ni Windows sin NVIDIA (es CUDA 12.8) → habría que construir un bundle propio (Python embebido + torch CPU/CUDA + código + modelos), factible ❓ pero no probado.
   - **Conclusión honesta**: «100 % automático y sin ningún aviso del SO» solo se consigue pagando firmas (contradice el coste cero). La variante gratuita exige **una única confirmación manual de seguridad** por equipo y versión, y el resto (modelos, verificación, arranque, conservación, desinstalación) sí puede ser 100 % automático.
3. **El navegador no puede instalar programas nativos** 📄: ninguna de las piezas anteriores se puede descargar y ejecutar «en silencio» desde una página web; lo que sí puede hacer la página es detectar, guiar y coordinar (ver §7).

---

## 6. Viabilidad específica

### 6.1 MacBook Air Intel 8 GB (nuestro entorno) — **NO VIABLE para canciones completas** 📄
- **Sin GPU utilizable**: PyTorch MPS requiere Apple Silicon (Apple/PyTorch docs; las iGPU Intel de Mac «no tienen soporte» según el equipo de PyTorch). No hay CUDA/ROCm/XPU en macOS Intel.
- **CPU**: modo oficial «Slow, for testing only» (BENCHMARK.md); timeout por defecto 600 s que corta la generación (#840); reportes reales de 20+ minutos por canción incluso en CPUs de escritorio (#42); el mantenedor no promete velocidad usable.
- **RAM**: DiT 2B en INT8 (~2,5–3 GB) + Qwen3-Embedding-0.6B + VAE + runtime de PyTorch + macOS ≈ agota los 8 GB (swap/OOM probable) ❓ (componentes 📄, suma ❓ sin medir).
- Mejor caso realista: clips experimentales de 10–30 s con timeout ampliado y el equipo saturado. **No sirve para rutinas de 2–4 min.**

### 6.2 Ordenadores de usuarios
- **Viables**: Windows/Linux con NVIDIA ≥6 GB (RTX 30xx: <10 s/canción 📄); ≥4 GB VRAM con DiT-only+INT8 para clips/canciones cortas; Apple Silicon ≥16 GB (backend MLX oficial ❓ no probado en nuestra investigación); AMD ROCm 6+ con preparación específica; portátiles Windows con iGPU Intel Ultra (probado por el propio equipo ACE-Step 📄).
- **No viables**: equipos solo-CPU con <16 GB RAM (la mayoría de portátiles de oficina), todos los móviles/tablets.

### 6.3 Raspberry Pi
- Debe **seguir sirviendo SkateDS y orquestar**, nunca generar (10 GB de modelos + inferencia sin GPU). Todo el diseño de §7 parte de ahí.

---

## 7. Arquitectura propuesta (Pi publica; el ordenador genera)

**Problema de conectividad documentado (2026)** 📄: una página HTTPS que intenta hablar con un servicio en `http://localhost` del usuario encuentra **tres puertas distintas por navegador**: Chromium la permite pero exige el **prompt de permiso Local Network Access (LNA)** (sucesor de PNA; las cabeceras `Access-Control-Allow-Private-Network` están **deprecadas** — «no añadir PNA a código nuevo» según la guía oficial de Chrome); Firefox pasa hoy e implementa LNA con aviso; **Safari/WebKit bloquea el subrecurso `http://localhost` directamente** (no aplica la excepción de origen confiable a subrecursos). Un puente directo navegador→motor **no funciona en Safari**.

**Solución propuesta: arquitectura de extracción (pull) — el motor es quien se conecta al Pi**, no al revés:

1. **Motor auxiliar** («MDS Motor Musical») en el ordenador del usuario: app que ejecuta `acestep-api` (REST local, con API key) y un pequeño agente que:
   - se **empareja** con la cuenta SkateDS del usuario (token de dispositivo generado en la web, pantalla de emparejamiento con código corto);
   - **consulta al Pi por HTTPS** (conexión saliente normal: sin mixed content, sin LNA, sin importar el navegador, incluido Safari) si hay trabajos pendientes;
   - descarga el trabajo (solo descripción y parámetros), **genera con el motor local**, y sube el WAV al Pi.
2. **Pi (SkateDS)**: cola de trabajos por usuario con los contadores de cuota ya diseñados (5/usuario/día + tope global, atómicos, con bloqueo por concurrencia); endpoints de registro de motor, entrega de trabajo y recepción de audio autenticados con sesión+token de dispositivo; la web consulta «¿hay motor emparejado para esta cuenta?» para pintar el estado real.
3. **Web del Compositor**: botón «Crear canción con IA» → estados localizados (es/ca/gl/eu): sin motor («requiere un ordenador compatible…»), preparar (progreso de descarga de modelos retransmitido por el Pi), listo, generando (estimación), completado (el audio entra por los caminos existentes: Escuchar, Enviar al Editor, Multipista, Mis músicas, exportar WAV/MP3), error/reintento. En móvil/tablet sin motor emparejado: aviso localizado sin bloquear el resto de SkateDS.
4. **Detección fiable sin clasificar móviles a ciegas**: el criterio real es la existencia de un motor emparejado en esa cuenta (no el user-agent). Para el motor local: detección de GPU real del equipo (CUDA/MPS/VRAM) reportada por el propio motor; si no alcanza el mínimo, el motor lo declara y la web lo explica.
5. **Almacenamiento**: modelos en datos de aplicación del motor (`~/Library/Application Support/…`, `%APPDATA%`, `~/.local/share`), **nunca en el directorio de SkateDS** ni en el Pi. Desinstalar = borrar la app y su carpeta; actualizar = versión pinneada del motor + `huggingface-cli download` incremental; integridad = checksums LFS/ETag de HF y reanudación de descargas parciales.
6. **Seguridad**: el motor solo escucha en 127.0.0.1 con API key; el Pi no abre puertos nuevos (HTTPS existente); el agente valida el certificado/token del Pi; el trabajo contiene solo descripción y parámetros (sin código ejecutable); fallos del motor nunca dejan SkateDS inutilizable (el Compositor local sigue funcionando; estados de error claros).
7. **Independencia** 👁: motor nuevo, sin tocar `separacion.js`, `/api/computo/analisis`, `/api/compositor/ia/audio` ni la integración Stability.

**Variante secundaria** (solo Chrome/Firefox): fetch directo del navegador a `127.0.0.1` con CORS + aceptar el prompt LNA; útil como camino rápido, pero no como único camino (Safari).

---

## 8. Riesgos y limitaciones

1. **Hardware**: la experiencia «gratis» depende de que el usuario tenga GPU adecuada; en equipos modestos no habrá canciones completas (documentado arriba).
2. **Instalación**: sin pagar firmas (99 $/año Apple; certificado Windows), habrá un aviso de seguridad manual la primera vez por equipo. Es unTrade-off real, no evitable 📄.
3. **Mantenimiento**: versiones de PyTorch/Python 3.11–3.12; el motor ACE-Step evoluciona rápido (v3-preview, XL…); pinnear versiones y probar antes de actualizar.
4. **Modelos**: ~10 GB en disco del usuario; primera preparación de minutos (según ancho de banda); el tiempo de generación en GPU es de segundos, en CPU no es razonable.
5. **Calidad/coherencia**: los modelos pueden repetir patrones o no ceñirse al prompt; prevalidar con rutinas reales antes de ofrecerse.
6. **Abuso de la cola**: sin cuota, un motor emparejado podría saturar el Pi; los contadores server-side ya diseñados son obligatorios.
7. **Riesgo de obsolescencia del informe**: precios/licencias verificados el 26/10/2026; re-verificar antes de decidir.

---

## 9. Plan de pruebas reproducible (para la fase siguiente, con autorización)

| # | Prueba | Criterio de pase |
|---|---|---|
| T1 | Instalar ACE-Step 1.5 (docs oficiales) en una máquina con NVIDIA ≥6 GB y generar clip de 30 s | Completa en <2 min, WAV 48 kHz válido |
| T2 | Canción de rutina completa (2–4 min, `instrumental:true`) en esa máquina | Archivo completo, sin cortes, calidad aceptada por el club |
| T3 | En el MacBook Air Intel 8 GB: modo DiT-only INT8, clip de 10 s, `ACESTEP_GENERATION_TIMEOUT` ampliado | Medir tiempo/memoria; se documenta el resultado aunque sea negativo (esperado: inviable) ❓ |
| T4 | Matriz de navegadores (Chrome/Firefox/Safari): variante pull vs. fetch directo | Pull funciona en los 3; fetch directo solo en Chrome/Firefox (con prompt LNA) |
| T5 | Descarga parcial → reanudación; verificación de hash; falta de espacio | Reanuda, valida, informa claro |
| T6 | Cuotas: 5/usuario/día + tope global con peticiones simultáneas al Pi | Bloqueo correcto, sin carreras (Lock) |
| T7 | Desinstalar/reinstalar motor y modelos | Sin restos en el directorio de SkateDS ni en el Pi |
| T8 | Móvil/tablet sin motor | Aviso localizado; resto de SkateDS intacto |
| T9 | Caída del motor a mitad de generación | Web muestra error/reintento; Compositor local sigue operativo |

---

## 10. Recomendación

**Conclusión explícita: hoy (26/10/2026) no existe una opción que cumpla los requisitos completos** — canciones completas con voz + coste cero + preparación 100 % automática sin avisos del SO + viable en el Mac Intel 8 GB. La cadena se rompe en dos eslabones documentados: no hay generación completa con voz en navegador, y el Mac Intel sin GPU no puede ejecutar los modelos (CPU «solo para pruebas», 8 GB de RAM).

**Recomendación fundamentada** (por orden de preferencia):
1. **Si el club dispone de un ordenador con GPU adecuada (NVIDIA ≥6 GB, o Apple Silicon ≥16 GB)**: adoptar **ACE-Step 1.5 (MIT)** con la arquitectura Pi + motor auxiliar por extracción de §7. Es gratuito, sin cuentas, sin claves comerciales, con licencias limpias de código y pesos, canciones completas con voz/instrumental, y su REST local encaja con el emparejamiento. Preparación de modelos automática; instalación del motor con una única confirmación de seguridad (o 99 $/año de notarización si se quiere cero fricción).
2. **Con el hardware actual (MacBook Air Intel)**: **no intentar** la generación completa; si se quiere experimentar, limitarlo a clips cortos de prueba (T3), nunca como función de producto.
3. **Mientras tanto**: mantener el Compositor como está (síntesis local + Stability admin-only inerte) y reevaluar dentro de 6–12 meses (CPU de ACE-Step, port WebGPU de algún modelo, o hardware nuevo). La vía cloud de pago (Treblo, informe del 26/10/2026) sigue siendo la única con calidad «radio» inmediata, pero contradice el requisito de coste cero y queda a la espera de decisión.

**Pendiente de tu decisión.** No se implementará nada sin autorización expresa; si apruebas la opción 1, el primer paso ejecutable y verificable es T1+T2 en una máquina con GPU, y después la integración Pi+motor según §7 con copias de seguridad, cuotas y los cuatro idiomas.
