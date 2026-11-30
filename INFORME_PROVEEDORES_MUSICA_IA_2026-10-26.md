# Informe — Proveedores de generación musical IA para el Compositor de SkateDS

**Fecha de comprobación:** 26/10/2026 · **Versión de SkateDS inspeccionada:** 9.12.4 · **Autor:** investigación previa a integración
**Alcance:** Fase 1 (inspección + investigación) y Fase 2 (decisión) del encargo. **No se ha modificado ningún archivo de código.**

---

## 1. Estado real de SkateDS (comprobado en el repositorio)

- El Compositor musical ya tiene **dos vías de IA preparadas**, ambas solo administrador e inertes sin clave:
  - **Descripción → parámetros** (texto): parser local determinista + fusión con IA vía `POST /api/ia` (orquestador Groq/Vireonix/OpenCode/FreeLLMAPI, cortacircuitos y registro en `uso_ia.jsonl`). Interfaz: `js/compositor-ui.js` (`interpretarConIA`), botón «Interpretar con IA».
  - **Descripción → audio**: `POST /api/compositor/ia/audio` en `servidor.py` (sección «Audio con IA externa para el Compositor musical»), cableado a **Stability AI `stable-audio-2.0`**, clave en `ia_audio.key` (0600, en `NUNCA_SERVIR`). Sin clave responde «no configurado» y no sale a la red.
- Autenticación reutilizable para cuotas: `usuarios.json` con `id` estable (`u_…`), roles admin/pro/free, sesiones por cookie (`mds_sesion`), persistencia en `sesiones.json`. El servidor es `ThreadingHTTPServer` → **los contadores de cuota necesitarán bloqueo atómico** (reserva → confirmación/liberación).
- i18n: `js/i18n/dic_{es,ca,gl,eu}.js` (4 idiomas).
- El repositorio **no tiene commits**; el procedimiento de copias del proyecto es `.bak` con fecha + `backup.py`.
- Nota de mantenimiento: el endpoint de Stability cableado (`/v2beta/audio/stable-audio-2.0/…`) difiere del publicado hoy por Stability (`/v2beta/audio/stable-audio-2/…` sincrónico y `/v2beta/audio/stable-audio/text-to-audio` asíncrono para 3.0). No se ha cambiado nada: sin clave no es comprobable, y sustituir a ciegas está prohibido por el encargo.

## 2. Proveedores investigados y fuentes oficiales

| Proveedor | API oficial | Cuota gratuita real | Renovación | Tarjeta | Coste después | Duración / instrumental | Condiciones clave | Veredicto |
|---|---|---|---|---|---|---|---|---|
| **Treblo** (antes Sonauto) | ✅ `api.treblo.com/v1`, Bearer, tareas con sondeo o webhook | **1.500 créditos al registrarse (15 canciones)**, acceso completo a la API | **No: regalo único inicial** | No, para la prueba | $0,06/canción (PAYG, no caduca) o $11/mes = 200 canciones | v3: 2–4 min, máx. 4:45; `instrumental:true`; formatos mp3/wav/flac/ogg/m4a | Uso comercial en productos propios ✅; outputs son del cliente ✅; no entrenan con tus datos ✅; **atribución obligatoria** «Powered By Treblo» con enlace (§6); **las canciones se borran de sus servidores a la semana** → hay que descargarlas; fallo = no cobra créditos | **Mejor candidato cloud, pero NO cumple «cuota gratuita recurrente»** |
| **Stability AI** (Stable Audio 3.0/2.5) | ✅ | **25 créditos al registrarse** (≈3 generaciones a 8 créditos ≈ $0,08 cada una) | No | No | $0,08/generación (1 crédito = $0,01) | 3.0 hasta 6 min; 2.5 hasta 3 min; instrumental por prompt | Uso comercial ✅; fallos no cobrados; sin entrenamiento con tus datos | No cumple cuota recurrente |
| **Suno** | ⚠️ Existe plataforma de API pero **solo por invitación** (sin registro ni precios públicos, comprobado oct. 2026) | Los «50 créditos diarios» son **solo de la app web**, no de la API | — | — | — | — | Plan gratuito: uso personal no comercial | **Descartado**: sin API self-service |
| **Udio** | ❌ Sin API pública (help center, desde 03/2025 y vigente en 2026) | — | — | — | — | — | **Prohibido descargar los outputs** desde el acuerdo con Universal (29/10/2025) | **Descartado** |
| **ElevenLabs Music** | ✅ | 10.000 créditos/mes (música: 900 créditos/min → pocos minutos) | Mensual (no diaria) | No | $0,15/min de música (máx. 5 min) | Hasta 5 min | Licencia comercial solo desde Starter ($6/mes) | No cumple cuota suficiente ni gratuita recurrente |
| **Mureka** | ⚠️ (fuente secundaria; no verificado en página oficial) | Plan gratis con generaciones limitadas (según terceros) | — | — | ~$0,07/canción | — | — | Datos no confirmados en fuente oficial |
| **ACE-Step 1.5** (autoalojado, no es «proveedor cloud») | ✅ Modelo abierto **Apache 2.0** | **Ilimitado** (sin cuota ni clave) | — | — | Coste cero recurrente; coste real: hardware e integración | 10 s – 10 min; instrumental; 48 kHz estéreo | Sin restricciones de uso comercial de outputs (Apache 2.0) | **Única vía con coste recurrente cero**; viable en Mac (Apple Silicon, ~26 s/min de audio en M2 Max; <4 GB VRAM), **no viable en la Raspberry Pi** |

**Fuentes oficiales consultadas (26/10/2026):**
- Treblo: `treblo.com/developers/docs` (API v1: `/generations/v3`, 100 créditos/canción, `length_range` múltiplos de 30, streaming, `instrumental`), `treblo.com/developers/pricing` (prueba 1.500 créditos/15 canciones sin tarjeta; planes desde $11/mes), `treblo.com/api-terms` (20/08/2026: §2 licencia y uso comercial, §3 propiedad de outputs, §6 atribución, §8 créditos), `treblo.com/blog/sonauto-is-now-treblo` (cambio de nombre, 03/06/2026). En docs: «Songs may be deleted from our servers one week (168 hours) after they were generated» y «FAILURE … no credits were deducted».
- Stability: `docs.stability.ai/pricing` (1 crédito = $0,01; Stable Audio 3.0 y 2.5 = 8 créditos por generación), `platform.stability.ai` (FAQ: 25 créditos gratis al registrarse, sin tarjeta; fallos no cobrados; 150 peticiones/10 s), `docs.stability.ai/api-reference/stable-audio/text-to-audio`.
- Suno: `help.suno.com` (plan gratis 50 créditos diarios = app; renovación UTC), `platform.suno.com` (API solo login para cuentas existentes; sin precios públicos).
- Udio: `help.udio.com` («Udio public API» — no ofrecen API pública), cobertura AP (02/11/2025) sobre la prohibición de descargas tras el acuerdo UMG.
- ElevenLabs: `elevenlabs.io/pricing/api` (Eleven Music $0,15/min, límite 5 min) y `elevenlabs.io/pricing` (Free 10.000 créditos/mes; música 900 créditos/min; licencia comercial desde Starter).
- ACE-Step: `github.com/ACE-Step/ACE-Step-1.5` y `github.com/ace-step/ACE-Step` (Apache 2.0; 10 s–10 min; tabla de compatibilidad GPU; rendimiento MacBook M2 Max), `huggingface.co/docs/diffusers/api/pipelines/ace_step`.

## 3. Decisión (Fase 2)

**Ningún proveedor cloud cumple TODOS los requisitos**, y el requisito que fallan todos es el mismo: **cuota gratuita recurrente** (diaria/semanal/mensual) para un servicio compartido. Treblo y Stability solo regalan créditos iniciales; Suno no tiene API self-service; Udio prohíbe incluso descargar; ElevenLabs es de pago con licencia comercial desde el primer euro.

Por el criterio del encargo —«Si ninguno cumple los requisitos, no contrates servicios, no consumas créditos de pago y no sustituyas a ciegas la integración existente»— **no se ha contratado nada, no se ha consumido crédito alguno y no se ha tocado el código**. La funcionalidad actual queda intacta (versión sin cambios: 9.12.4).

### Caminos reales que sí existen

1. **Treblo como proveedor de pago asumido** (recomendado si se acepta un coste pequeño y controlado):
   - Registro sin tarjeta → **15 canciones gratis** para validar la integración de principio a fin (consumo real, sin pagar).
   - Después: PAYG a **$0,06/canción** (los créditos PAYG no caducan nunca) o Starter $11/mes (200 canciones/mes ≈ 6-7 canciones/día de media). Con límite individual 5/día y tope global 40/día, el peor caso PAYG ≈ $2,40/día solo si se agota el tope cada día.
   - Obligación: atribución visible «Powered By Treblo» con enlace a treblo.com (renunciable solo con acuerdo comercial).
   - Obligación técnica: descargar el audio y guardarlo en SkateDS **en el momento** (Treblo borra los archivos a la semana y las URLs caducan).
   - La política de reservas encaja perfecta con su modelo de tareas: `FAILURE` no consume créditos → reservar localmente, confirmar al `SUCCESS`, liberar en fallo definitivo, y ante resultado incierto consultar `GET /generations/status/{task_id}` sin reenviar la generación.
2. **ACE-Step 1.5 autoalojado** (única vía con coste recurrente cero): Apache 2.0, instrumental, hasta 10 min. Requiere un servicio Python aparte con pesos descargados y GPU/Apple Silicon; en la Raspberry Pi de producción **no es viable**; en el Mac sí con calidad/tiempo razonables. Es un proyecto de integración mayor (no un proveedor con clave).
3. **Mantener lo actual**: composición local (ya operativa sin conexión) + Stability admin-only inerte hasta que haya clave.

### Diseño de cuota preparado para cuando se valide proveedor (Fase 3, sin implementar)

- **Individual:** 5 generaciones satisfactorias/usuario/día, zona horaria **Europe/Madrid** (documentada y coherente con los usuarios del proyecto; Suno usa UTC, lo cual es irrelevante para contadores propios).
- **Global:** tope por debajo de la concesión del proveedor (p. ej. 40/día si hubiera 50 gratuitas; con Treblo de pago, un tope de coste diario configurable).
- **Servidor, nunca cliente:** contadores en un JSON propio (`cuota_musica.json`, patrón de los demás archivos de estado), protegido con `threading.Lock` por la concurrencia de `ThreadingHTTPServer`; **reserva atómica antes de llamar** al proveedor; consumo definitivo solo en éxito; liberación en fallo definitivo sin consumo; ante resultado incierto, consultar el estado de la tarea (task_id) en vez de repetir la petición; clave solo en fichero 0600 dentro de `NUNCA_SERVIR`.
- Mensajes localizados en es/ca/gl/eu, incluido «Has agotado tus 5 generaciones diarias…».

## 4. Archivos modificados y copias de seguridad

- **Código modificado: ninguno.** Copias de seguridad: no aplicable (no hubo edición de archivos).
- Único archivo nuevo: este informe (`INFORME_PROVEEDORES_MUSICA_IA_2026-10-26.md`), documentación de investigación.

## 5-6. Implementación de límites y pruebas

- No implementados: la Fase 3/4 del encargo está condicionada a que la investigación valide un proveedor, y la validación ha sido negativa en el requisito de cuota gratuita recurrente. Implementar la maquinaria de cuota sin proveedor validado sería código especulativo sobre `servidor.py` (304 KB, delicado) sin propósito.
- Pruebas ejecutadas: las de investigación (verificación de fuentes oficiales arriba citadas). No hay pruebas funcionales que ejecutar al no haber cambios.

## 7. Versión

- Sin cambios: **9.12.4** (no hay cambios de código que la justifiquen).

## 8. Lo que necesitaría el administrador si se aprueba Treblo

- Crear cuenta de API en `treblo.com/developers` (sin tarjeta) y enviar la clave al servidor por el mismo mecanismo que las existentes (fichero tipo `ia_audio.key`, 0600, jamás por HTTP ni en logs; idealmente un `POST /api/admin/…` que solo escribe y nunca devuelve la clave).
- Aceptar y mostrar la atribución «Powered By Treblo» (enlace a treblo.com) en la caja de audio IA del Compositor.
- Aceptar el modelo de coste (15 canciones de prueba gratis; luego $0,06/canción o plan mensual) y decidir el tope global diario.
- O, alternativamente, aprobar el estudio de autoaloje de ACE-Step 1.5 en el Mac como vía de coste cero recurrente.
