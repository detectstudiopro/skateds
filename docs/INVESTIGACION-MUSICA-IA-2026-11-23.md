# Investigación de viabilidad — generación musical con IA en producción de SkateDS

**Fecha:** 23 de noviembre de 2026 · **Tipo:** solo investigación (no se ha instalado,
contratado ni modificado nada) · **Autor:** OpenCode, por encargo del propietario.

Leyenda de fiabilidad: **[V]** verificado en fuente oficial esta sesión ·
**[E]** estimado (cálculo a partir de datos verificados) · **[NV]** no verificado
(no he podido comprobarlo en esta sesión).

---

## 0. Resumen ejecutivo

| Pregunta | Respuesta corta |
|---|---|
| 1. ¿Se puede en la infraestructura actual? | **No.** Sin GPU, 5 GB de RAM, un solo proceso, sin SSH. Un modelo real tardaría decenas de minutos por canción. |
| 2. ¿Qué infraestructura haría falta? | No un servidor propio: una **API de generación** llamada desde `servidor.py`. Cero servidores que mantener. |
| 3. ¿API externa fiable? | **Sí.** Replicate (modelos *Official*, pago por segundo, sin suscripción) y la API oficial de ElevenLabs. |
| 4. ¿Mejor calidad musical? | **Google Lyria 3.5** (canciones completas de ~3 min con voz y letra) o **MiniMax Music 1.5/2.5** (hasta 4 min, voz). |
| 5. ¿Más económica? | **ElevenLabs Music**: gratis 10 000 créditos/mes ≈ 11 min de música (uso **no** comercial); 6 $/mes con uso comercial. |
| 6. ¿Recomendación para producción? | **ElevenLabs Music vía su API oficial**, con llave cifrada en el servidor y botón de apagado en Admin. Si exigimos 0 € permanente: espacio ZeroGPU propio con ACE-Step, aceptando sus límites. |
| 7. Limitaciones y riesgos | Coste por uso (salvo el plan gratuito), letra generada por máquina, marca de agua SynthID en Lyria, y que la calidad de la voz todavía no es de estudio. |
| 8. Arquitectura recomendada | Proxy en `servidor.py` (la llave nunca sale del servidor) + trabajo asíncrono con estados + audio guardado en `datos/` + importación al proyecto por el camino que ya existe. |

---

## 1. Estado real de la infraestructura actual (comprobado)

**Plan de OuiHeberg: «Python Alpha 3.13»** —datos de la página oficial del producto **[V]**:

| Recurso | Valor |
|---|---|
| Precio | 2,99 €/mes IVA incluido |
| Procesador | 4 vCores Xeon (**sin GPU**) |
| Memoria | 5 GB DDR4 |
| Almacenamiento | 15 GB SSD |
| Acceso | Panel + SFTP. **«Aucun accès SSH requis»** (no hay SSH de usuario) |
| Aplicaciones | **«Chaque hébergement Python lance un seul fichier à exécuter, donc une application»** |
| Extra | pip desde el panel, CRON, 5 copias de seguridad, Proxy Manager, anti-DDoS |

**Comprobado además en el servidor real (SFTP) [V]:**

- La app es **un único proceso Python** (`app.py` → `runpy` → `servidor.py`), escuchando en el puerto 8206.
- `/skateds/bin/` ya contiene bin grandes: ffmpeg (29 MB), `node` (127 MB), `opencode` (214 MB), rclone (85 MB). Es decir: el disco ya está razonablemente usado, pero hay margen.
- El servidor **sí puede hacer llamadas HTTPS salientes**: es lo que hace hoy con los proveedores de IA (Groq, Vireonix, FreeLLMAPI…) que están configurados en `datos/`.
- Persistencia: los datos viven en `datos/` y no se borran solos (así está documentado y así se comporta).

**Conclusión del apartado:** el alojamiento sirve perfectamente para **orquestar** una generación, no para **ejecutarla**.

---

## 2. Opción A — generar dentro de OuiHeberg

**Veredicto: no es viable.** Razones, todas **[V]** salvo la marcada:

1. **Sin GPU.** Los planes Python y los VPS de OuiHeberg (Xeon Platinum / Ryzen 9) no ofrecen aceleración; la página de producto no menciona GPU en ninguna oferta **[V]**.
2. **Memoria justa.** 5 GB totales compartidos con la app. Los modelos abiertos que suenan bien (ACE-Step, YuE, SongGeneration) piden de 8 a 24 GB de VRAM **[NV]** (no medido aquí; las fichas de los modelos lo indican, no las he abierto una a una).
3. **Un solo proceso.** «Un seul fichier à exécuter» **[V]**: no puede haber un motor de generación vivo junto a la app. El CRON lanza tareas puntuales, no un servicio permanente.
4. **Tiempo por resultado.** MusicGen-small (300 M parámetros) sobre 4 núcleos de CPU: del orden de **10 a 40 minutos por 30 segundos de audio** **[E]** (cálculo a partir del coste de la GPU en Replicate y del tiempo medido allí: 34 s en una A100 ≈ 2 000 veces más rápida que 4 núcleos).
5. **Fair use.** Los planes compartidos tienen política de uso justo **[V]** (existe la página; no la he leído entera): un proceso de minutos de CPU al 100 % por canción no es el uso previsto.

**Nota honesta:** no lo he medido en el servidor (habría sido una prueba de carga contra producción, fuera de este encargo). Las razones 1-3 ya son suficientes para descartarlo.

---

## 3. Opción B — servidor independiente de generación

### B1. VPS de OuiHeberg (precios oficiales verificados **[V]**)

| Plan | Precio | RAM | CPU | Disco |
|---|---|---|---|---|
| VPS 01G (solo IPv6) | 1,80 €/mes | 1 GB | 1 vCore | 10 GB |
| VPS 04G | 7,00 €/mes | 4 GB ECC | 2 vCores | 45 GB |
| VPS 08G | 9,59 €/mes | 8 GB ECC | 3 vCores | 50 GB |
| VPS 12G | 16,99 €/mes | 12 GB ECC | 4 vCores | 70 GB |

Tienen raíz SSH, systemd, Docker y red privada gratuita entre VPS **[V]**. **Pero ninguno tiene GPU**, así que heredan el problema de la opción A: solo serviría para modelos diminutos y con tiempos de minutos por clip **[E]**. **Descartado como motor musical**, útil en cambio como ignoto si algún día hace falta otro servicio auxiliar.

### B2. GPU VPS de terceros (Runpod, Vast.ai, Lambda…)

No lo he investigado a fondo en esta sesión **[NV]**: no es gratuito (se paga por hora, del orden de 0,2-0,5 $/h en GPU modestas **[E]**), y mantenerlo encendido permanentemente serían ~70-150 $/mes **[E]**. Apagarlo cuando no se usa convierte el «servidor permanente» en un servicio sin garantía de estar listo. **No encaja con el requisito de permanente + económico.**

### B3. Espacio propio en Hugging Face Spaces con ZeroGPU (documentación oficial **[V]**)

| Dato | Valor |
|---|---|
| Coste de **uso** | Gratuito para todos los usuarios |
| Cuota diaria de GPU | Sin cuenta 2 min/día · cuenta gratuita **5 min/día** · PRO 40 min/día |
| Cuota diaria de GPU | Precio PRO no verificado en esta sesión **[NV]** (página de suscripción de HF) |
| Alojar espacio propio | Gratis: hasta **2 espacios** ZeroGPU por cuenta personal (correo verificado, cuenta > 30 días) |
| Hardware | Media RTX Pro 6000 Blackwell (48 GB VRAM); duración por llamada configurable (60 s por defecto) |
| Requisitos | Solo SDK de Gradio; PyTorch 2.8+; Python 3.12/3.10 |
| Fiabilidad | Infraestructura **compartida** con colas; sin SLA; Spaces se dormitan si no se usan |

Con 5 min/día de GPU gratuitos caben del orden de **5-10 canciones por día** **[E]** (una canción de 2-3 min tarda ~30-60 s de GPU), compartidas por **todos** los usuarios de SkateDS. El navegador no llama al espacio: lo hace `servidor.py` con la llave de HF. Es la única ruta **0 € permanente** de verdad, con dos peros honestos: es «mejor esfuerzo», no un servicio garantizado, y alguien tendrá que mantener ese espacio (versiones de dependencias, modelos que se duermen).

### B4. Modelo abierto en un VPS con GPU propio

Ya visto: 0 € permanente no existe aquí **[NV]** salvo pruebas gratuitas de créditos (Colab, Kaggle), que son precisamente eso: pruebas, no servicio.

---

## 4. Opción C — API de generación externa (la realista)

Todas se llaman por HTTPS desde `servidor.py` (que ya hace llamadas salientes **[V]**), así que **no añaden ningún servidor** y la llave vive cifrada en el servidor como las de IA de hoy.

### 4.1. Replicate — pago por segundo, sin suscripción **[V]**

Hechos verificados en su documentación:

- **Solo se paga el tiempo activo**: «When you use a public model on Replicate, you only pay for the time it's active processing your requests. Setup and idle time for the model is free.»
- **Si una ejecución falla, no se cobra.**
- Precios de hardware **[V]**: CPU 0,36 $/h · T4 0,81 $/h · L40S 3,51 $/h · A100 5,04 $/h · H100 5,49 $/h.
- **No hay capa gratuita para música**: la colección «try for free» es de imagen y vídeo **[V]**.
- Musica: **MusicGen cuesta ~0,047 $ por ejecución** (verificado en su página; 34 s típicos; pesos CC-BY-NC 4.0, **no comercial**) **[V]**.

Modelos de música disponibles en Replicate (todos «Official» = siempre encendidos y mantenidos, salvo ACE-Step) **[V]**:

| Modelo | Qué hace | Duración | Voz | Observaciones |
|---|---|---|---|---|
| **google/lyria-3.5** | Canciones completas con letra y estructura; prompt con etiquetas `[Verse]`/`[Chorus]` y marcas de tiempo; «Instrumental only, no vocals» para instrumental | Hasta ~3 min (pruebas: 2 min 50 s) | Sí, en el idioma del prompt | 35-50 s por canción; MP3 192 kbps o WAV 48 kHz; **marca SynthID** en cada archivo; bloquea pedir voz de un artista concreto o letras con copyright |
| **minimax/music-1.5** | Canciones completas; pista de referencia (5-30 s) para aprender estilo; letras hasta 600 caracteres | Hasta 4 min | Sí (inglés y chino) | Los datos se envían a MiniMax (su política de privacidad) |
| **minimax/music-2.5** | El más nuevo de MiniMax: voz natural, etiquetas de estructura, letras hasta 3 500 caracteres | Completa | Sí | Sin detalles de precio verificados **[NV]** |
| **elevenlabs/music** | Canciones «de estudio» con o sin voz; plan de composición detallado | Hasta 5 min | Sí / no (`force_instrumental`) | **«Generated music is yours to use commercially under ElevenLabs Music Terms. No training on your outputs»** [V] |
| **stability-ai/stable-audio-2.5** | Instrumental y efectos; pesos abiertos (autoalojable) | ~3 min | No | También hace inpainting/continuación de audio |
| **lucataco/ace-step** | Canciones completas con voz; ~20 s en una A100 (texto de Replicate) | Completa | Sí | Modelo comunitario; licencia = la de ACE-Step **[NV]**; precio por ejecución no verificado **[NV]** |
| **meta/musicgen** | Clips de 30 s, solo instrumental | 30 s | No | **0,047 $/ejecución [V]**; licencia **CC-BY-NC 4.0** (no comercial) |

**Precio por canción de los buenos (Lyria 3.5, MiniMax, ElevenLabs):** las páginas de modelo lo pintan por JavaScript y no he podido leerlo con el extractor **[NV]**. **Estimación [E]:** 35-50 s de GPU tipo A100/H100 ≈ **0,05-0,15 $ por canción** (50 s × 0,0014 $/s ≈ 0,07 $, más margen). Es decir, **20 canciones al mes ≈ 1-3 $/mes [E]**, sin cuota.

### 4.2. ElevenLabs directo (API oficial) — precios verificados **[V]**

| Plan | Precio | Créditos/mes | Minutos de música (900 créditos/min) | Uso comercial de la música |
|---|---|---|---|---|
| **Free** | **0 $** | 10 000 | **~11 min/mes** (≈ 5-6 canciones de 2 min) | **No** (el comercial es de Starter) |
| Starter | 6 $/mes | 30 000 | ~33 min/mes | **Sí** |
| Creator | 22 $/mes | 121 000 | ~134 min/mes | Sí |

- API propia, documentada, pensada para producción; la facturación es por créditos compartidos con el resto de productos.
- El plan gratuito es **una franquicia mensual real, no una prueba de 7 días**: se puede construir y funcionar con ella, pero **sin uso comercial** y con ~11 min/mes.

### 4.3. Proveedores descartados

- **music.codeapi.pro (AuraForge):** ya lo habéis descartado; revendedor de Suno/DALL·E, sin Términos ni Privacidad publicados (404) y 19 $/29 días **[V]**.
- **Suno directo:** no tiene API pública oficial que haya podido verificar **[NV]**; todo lo que hay son revendedores.
- **Spaces sueltos de HF clones de MusicGen:** la búsqueda oficial de Spaces devuelve mayormente espacios con error, pausados o de aficionados **[V]** (lo comprobé: no es una base sobre la que montar producción).

---

## 5. Tabla comparativa

Fiabilidad: **[V]** verificado · **[E]** estimado · **[NV]** no verificado.

| Opción | Coste real | Calidad | Canciones completas | Voz | Comercial | Dónde corre | Fiabilidad | Mantenimiento |
|---|---|---|---|---|---|---|---|---|
| **A · Dentro de OuiHeberg** | 0 € | Baja (models pequeños) | No (clips) | No | Depende del modelo | En el propio hosting | N/A: ** no cabe** | — |
| **B1 · VPS OuiHeberg** | 1,80-16,99 €/mes **[V]** | Baja-media | Solo clips largos | No | Depende | VPS propio | Sí, pero sin GPU | Sistema completo |
| **B3 · Space ZeroGPU propio** | **0 €** (5 min GPU/día por cuenta gratuita) **[V]** | La del modelo elegido | Sí (ACE-Step) | Sí | La del modelo | Infra de HF compartida | **Mejor esfuerzo** (sin SLA, con colas) | Medio: Gradio, versiones, modelos |
| **C1 · Replicate + Lyria 3.5** | ~0,05-0,15 $/canción **[E]**, sin cuota | **Alta** (Google) | **Sí (~3 min)** | **Sí** | Por condiciones de Google/Replicate **[NV]** | Replicate (siempre encendido) | Alta (modelo *Official*) | Nulo |
| **C2 · Replicate + MiniMax 1.5/2.5** | No verificado **[NV]**, mismo orden | Alta | Sí (hasta 4 min) | Sí (EN/ZH) | Por condiciones de MiniMax **[NV]** | Replicate | Alta | Nulo |
| **C3 · ElevenLabs API oficial** | **0 $** (~11 min/mes) · 6 $/mes (comercial) **[V]** | Alta | Sí (hasta 5 min) | Sí/no | **Explícito: sí** (tier de pago) **[V]** | ElevenLabs | Alta | Nulo |
| **C4 · Replicate + MusicGen** | **0,047 $/ejec [V]** | Media | No (30 s) | No | **No: CC-BY-NC 4.0 [V]** | Replicate | Alta | Nulo |
| **C5 · Replicate + ACE-Step** | No verificado **[NV]** | Media-alta | Sí | Sí | Licencia abierta de ACE-Step **[NV]** | Replicate (modelo de comunidad) | Media (versión de comunidad) | Nulo |

---

## 6. Respuestas a las ocho preguntas

**1. ¿Podemos hacerlo en la infraestructura actual?**
No. 4 vCores sin GPU, 5 GB de RAM, un único proceso permitido y sin SSH. No es falta de configuración: es que el plan no está pensado para eso **[V]**.

**2. Si no, ¿qué infraestructura adicional necesitaríamos?**
Ninguna si usamos una API: `servidor.py` ya habla HTTPS con el exterior **[V]**. La infraestructura «adicional» es un proveedor de API y una llave guardada cifrada en el servidor (mecanismo que ya existe para la IA).

**3. ¿Podemos hacerlo mediante una API externa fiable?**
Sí. Replicate (modelos *Official*, pago por segundo, sin cuota) y la API de ElevenLabs. Ambas se integran con una llamada HTTPS y un sondeo del resultado, desde el servidor **[V]**.

**4. ¿Qué alternativa ofrece mejor calidad musical?**
**Google Lyria 3.5** (DeepMind) para canciones completas con voz, estructura y control de tempo; **MiniMax Music 2.5/1.5** como alternativa con hasta 4 minutos y letras largas. **ElevenLabs Music** es el que deja más claro el uso comercial **[V]**.

**5. ¿Cuál es la alternativa más económica?**
**ElevenLabs Music**: 0 $ con ~11 minutos de música al mes (uso no comercial), y 6 $/mes cuando haga falta el uso comercial **[V]**. Le sigue Replicate, sin cuota, a ~0,05-0,15 $ por canción **[E]**.

**6. ¿Qué opción recomendarías para producción y por qué?**
**ElevenLabs Music vía su API oficial**, con tres motivos:
1. **Derechos claros** por escrito: la música generada es tuya y usable comercialmente en el tier de pago; no entrenan con tus salidas **[V]**. Eso importa para una escuela.
2. **Coste predecible**: 6 $/mes dan ~33 min/mes; si un mes se genera menos, no se paga de más por canción.
3. **Cero mantenimiento**: ni GPU, ni servidor, ni modelo que se duerma. Si ElevenLabs falla, la app lo dice y el usuario sigue con el camino de siempre (importar música).

Y si el requisito de **0 € estricto** es innegociable: **espacio ZeroGPU propio con ACE-Step**, sabiendo que son ~5-10 canciones al día compartidas, sin SLA, y que habrá que mantenerlo.

**7. ¿Qué limitaciones y riesgos tendría?**
- **Coste por uso**: salvo en la franquicia gratuita, generar cuesta dinero. Recomendación: cuota diaria por usuario visible en Admin, para que no haya sorpresas.
- **La letra la escribe la máquina**: para patinaje artístico suele bastar un instrumental; la voz aparece solo si se pide. Lyria y compañía permiten «sin voces» **[V]**.
- **Marca de agua**: Lyria deja SynthID en cada archivo (inaudible) **[V]**. Conviene saberlo; no afecta al uso, pero es trazable.
- **Filtros**: Lyria bloquea prompts que pidan la voz de un artista concreto o letras con copyright **[V]**; a veces bloquea hasta prompts inocentes.
- **Dependencia de tercero**: si el proveedor cambia precios, modelos o términos, la función se apaga (hay previsión de botón de apagado en Admin).
- **Privacidad**: el prompt sale de tu entorno. Coherente con el «modo privado» que ya tienes en LibraryDS: conviene avisar en el propio diálogo.
- **Calidad no garantizada**: una canción generada no es una producción de estudio; para un programa de competición puede hacer falta elegir entre varias.

**8. ¿Cuál sería la arquitectura definitiva recomendada?**
Ver el apartado 7.

---

## 7. Arquitectura recomendada (sin implementar)

Objetivo: que funcione el flujo que pediste, sin sacar ninguna llave al navegador y sin depender de tu Mac.

```
Navegador (usuario)                servidor.py (OuiHeberg)              Proveedor
─────────────────────────          ─────────────────────────           ─────────────────
Música → «Generar con IA»
  prompt/estilo/vocal-sí-no
        │  POST /api/ia/musica/crear
        ▼─────────────────────────▶ valida sesión y cuota
                                     guarda trabajo en datos/ia-musica/
                                     (pendiente/procesando/listo/fallo)
                                     POST /music/generate  ────────────▶ ElevenLabs o Replicate
                                     ◀───────────────  generationId
  trabajo creado (id)  ◀───────────
        │  GET /api/ia/musica/estado?id=…  (cada 5-10 s)
        ▼─────────────────────────▶ sondea el proveedor si hace falta
                                     cuando está listo: DESCARGA el audio
                                     y lo guarda en datos/ia-musica/<id>.mp3
  «Listo» + escuchar  ◀───────────
        │  «Importar al proyecto»
        ▼─────────────────────────▶ copia a la biblioteca del proyecto
                                     (camino de importación que ya existe)
                                     análisis + validación, como siempre
```

Piezas concretas, todas apoyadas en mecanismos que SkateDS ya tiene:

1. **Llave en el servidor, cifrada** como `ia_*.key` de hoy (permisos 0600, nunca en el navegador) **[V: patrón existente]**.
2. **Trabajo asíncrono con estado persistente** en `datos/ia-musica/trabajos.json` (o SQLite): así un reinicio del servidor no pierde la cola y el usuario recuerda el resultado. Hoy los ajustes de IA ya se guardan cifrados en disco **[V]**.
3. **Sondeo desde el navegador** cada 5-10 s contra nuestro endpoint; nosotros sondeamos al proveedor solo cuando hace falta (respetando sus límites de peticiones).
4. **Descarga y custodia del audio**: el proveedor da una URL temporal; el servidor descarga el fichero a `datos/` y a partir de ahí es nuestro. **Límite duro de espacio** (p. ej. 500 MB) y borrado automático del fichero temporal tras importar al proyecto, para no engordar los 15 GB del plan.
5. **Cuota visible**: en Admin → IA se ve el consumo del mes y se puede apagar el generador con un interruptor. Por usuario, un máximo diario configurable (p. ej. 3 canciones) para que no haya sorpresas.
6. **Estados honestos** en la interfaz, como el resto de la app: «En cola», «Generando», «Listo», «Falló: <motivo>»; si el proveedor está apagado o sin llave, el botón lo dice en vez de esconderse.
7. **Aviso de privacidad** en el diálogo: «La descripción sale de tu equipo y se envía al proveedor».
8. **La importación reutiliza el camino existente**: el audio entra a la sección Música como un fichero importado más y pasa por análisis y validación. **Cero lógica nueva de audio.**

Coste de esta integración: solo horas de desarrollo; la infraestructura es la que ya tienes **[V]**.

---

## 8. Lo verificado, lo estimado y lo no verificado

**Verificado en fuente oficial esta sesión [V]**

- Plan Python Alpha: 4 vCores, 5 GB, 15 GB, sin SSH, una aplicación, CRON, pip, Proxy Manager (página de OuiHeberg).
- VPS OuiHeberg: 1,80 / 7,00 / 9,59 / 16,99 €/mes, sin oferta con GPU (página de OuiHeberg).
- ZeroGPU: gratuito, 5 min/día con cuenta gratuita, 2 espacios propios gratis, Gradio/PyTorch 3.12, 48 GB VRAM (documentación de HF).
- Replicate: pago solo por tiempo activo, fallos no cobrados, precios de hardware por hora, MusicGen 0,047 $/ejec, modelos Official de Lyria 3.5 (hasta ~3 min, 35-50 s, MP3/WAV, SynthID, bloqueo de voces de artistas), MiniMax 1.5 (4 min, EN/ZH, referencia), MiniMax 2.5, ElevenLabs Music (hasta 5 min, comercial explícito), Stable Audio 2.5, ACE-Step.
- ElevenLabs: Free 10 000 créditos/mes; música 900 créditos/min; comercial desde Starter 6 $/mes.
- Que SkateDS ya hace llamadas HTTPS salientes a proveedores de IA y guarda llaves cifradas (código y ficheros del servidor revisados por SFTP).

**Estimado [E]**

- Precio por canción en Replicate para Lyria/MiniMax/ElevenLabs (0,05-0,15 $), calculado desde segundos de GPU y precio por segundo: la página de cada modelo lo pinta por JS y no lo pude leer.
- Canciones por día con ZeroGPU gratuito (5-10), a partir de 5 min/día ÷ ~30-60 s de GPU por canción.
- Tiempo de MusicGen-small sobre 4 núcleos de CPU (10-40 min por clip), extrapolado del tiempo medido en GPU.
- Coste de un GPU VPS de terceros siempre encendido (70-150 $/mes).

**No verificado [NV]**

- Precio exacto por ejecución de Lyria 3.5, MiniMax 2.5 y ACE-Step en Replicate.
- Requisitos de VRAM concretos de ACE-Step / YuE / SongGeneration (no abrí sus fichas una a una).
- Precio de la suscripción PRO de Hugging Face.
- Si Suno llega a tener API pública oficial.
- Condiciones concretas de Replicate/Google/MiniMax sobre el uso comercial de las canciones (sí las de ElevenLabs).

**Biblioteca BYOX:** consultada como manda el aviso. Su sección de audio es DSP y MIR (análisis, efectos, plugins): **no contiene generación musical**, y no invento que esté. Lo digo explícitamente.

---

## 9. Límites respetados en esta misión

- No se ha instalado ningún motor ni dependencia.
- No se ha contratado nada ni creado ninguna cuenta.
- No se ha modificado código, configuración ni producción.
- No se han hecho pruebas que generen coste.

Este documento es el entregable. **Ninguna implementación empezará hasta tu autorización expresa.**