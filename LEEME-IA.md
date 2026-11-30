# IA en MusicDetectStudio — fuentes, cortacircuitos y administración

Cómo está montado el sistema de IA del servidor, cómo configurar cada
fuente, cómo renovar la clave de Groq y cómo diagnosticar fallos.
(Este fichero es la referencia operativa; el diseño está comentado en
`servidor.py`, secciones §8 y §8b.)

## Qué hay

`POST /api/ia {proveedor, prompt, contexto}` (SOLO administrador) ejecuta el
orquestador: elige fuente y modelo según la tarea, prueba candidatos en
orden, conserva resultados parciales y registra cada intento en
`uso_ia.jsonl`. El usuario nunca ve un error técnico; el administrador ve
todo en el panel de administración.

Fuentes disponibles (en el orden en que compiten):

| Fuente | Qué es | Credencial | Notas |
|---|---|---|---|
| **opencode** | Modelos descubiertos con el CLI oficial de OpenCode | Ninguna (la resuelve su propio cliente) | Catálogo dinámico, TTL 10 min. En la Raspberry no hay cliente: la fuente queda vacía y no molesta |
| **groq** | `openai/gpt-oss-120b` vía api.groq.com | `ia_groq.key` (servidor, 0600) | Límites gratuitos: 30 RPM / 1.000 RPD / 8.000 TPM / 200.000 TPD |
| **vireonix** | Endpoint `auto` de vireonix.ai | Ninguna | — |
| **freellmapi** | Router local OpenAI-compatible (34 proveedores detrás de un `/v1`) | `freellmapi.token` (servidor, 0600) | URL configurable; por defecto `http://127.0.0.1:3001/v1/chat/completions` |

## Cortacircuitos (§8b)

Cada llamada clasifica el fallo y pone una pausa POR FUENTE:

| Clase | Código | Pausa por defecto |
|---|---|---|
| `auth` | 401/403 | 600 s |
| `cuota` | 429 (respeta `Retry-After` si viene) | 60 s o lo que diga el proveedor |
| `modelo` | 404/410 | 120 s |
| `servidor` | 5xx | 90 s |
| `red` | timeout/DNS/conexión | 90 s |

- La pausa caduca sola: la fuente vuelve a participar sin intervención.
- El MISMO motivo no re-arma el reloj (no hay avisos repetidos); un motivo
  nuevo sí sustituye el estado.
- Un éxito limpia la fuente.
- Las pausas se ajustan en `config.json`: `{"ia": {"pausas": {"auth": 600, ...}}}`.
- Una fuente se puede apagar a mano sin tocar código:
  `config.json → {"ia": {"fuentes_off": ["vireonix"]}}`.
- OpenCode conserva además su cortacircuito propio POR MODELO (más fino).

## Configurar FreeLLMAPI

1. **Arrancar el router**: en este Mac está instalada la app de escritorio
   (`/Applications/FreeLLMAPI.app`, datos en
   `~/Library/Application Support/FreeLLMAPI/`). Se abre desde Aplicaciones
   y queda en la barra de menús; escucha SOLO en `127.0.0.1:31415`
   (configurado en su `config.json`). Para que arranque sola al encender:
   icono de bandeja → *Start at login*.
2. **Token**: el token unificado (`freellmapi-…`) se copia del popover de la
   bandeja (*Copy Key*) o del dashboard, y se guarda SOLO en el servidor:

   ```
   printf '%s' 'EL_TOKEN' > freellmapi.token && chmod 600 freellmapi.token
   ```

   El fichero está en `NUNCA_SERVIR`: nunca se sirve por HTTP y nunca debe
   copiarse al frontend ni a un log.
3. **URL**: si el puerto no es 3001, se fija en `config.json`:

   ```
   {"ia": {"freellmapi_url": "http://127.0.0.1:31415/v1/chat/completions"}}
   ```

   En la Raspberry Pi: FreeLLMAPI corre en la misma Pi (soporta ARM,
   ~40 MB) o en el Mac con un túnel privado (SSH/WireGuard). `127.0.0.1`
   del Mac NO es alcanzable desde la Pi.
4. **Claves de proveedor**: se añaden desde el dashboard de FreeLLMAPI
   (página *Keys*). Sin ninguna clave de proveedor el router responde pero
   no hay ruta de inferencia.

## Renovar la clave de Groq

La clave vive SOLO en el servidor. Dos caminos:

- **Desde el panel de administración** (recomendado): la nueva clave se
  genera en console.groq.com/keys y se envía por
  `POST /api/admin/ia/groq/clave {"clave": "gsk_…"}` (solo sesión admin).
  Se guarda con permisos 0600 y la fuente vuelve a participar al instante.
  No hay endpoint que DEVUELVA la clave: solo se escribe.
- **A mano**: escribir la clave en `ia_groq.key` (0600) y reiniciar.

**Comprobar sin gastar tokens**: `POST /api/admin/ia/comprobar
{"fuente": "groq"}` hace un `GET /v1/models` (coste cero) y clasifica el
resultado (clave válida / rechazada / sin respuesta). Igual para
FreeLLMAPI con `{"fuente": "freellmapi"}`.

> Ojo con las pruebas manuales hechas con `urllib` sin User-Agent propio:
> Cloudflare de Groq bloquea el User-Agent por defecto de python con un
> HTTP 403 (error 1010) que NO significa clave inválida. El servidor y el
> endpoint de comprobación envían `User-Agent: MusicDetectStudio-IA/1.0`
> y por eso no sufren ese bloqueo.

## Diagnosticar

- **Panel de administración → «Uso de IA»** y **«Fuentes de IA»**: por cada
  fuente, si está en pausa (⛔), apagada (🚫), cuándo fue su último acierto,
  cuándo vuelve a participar y si la pausa viene de un `Retry-After`.
  Debajo, las incidencias de las últimas 24 h AGRUPADAS por causa.
- **`uso_ia.jsonl`**: una línea por intento (fecha, fuente, modelo, ok,
  motivo técnico, tamaño del prompt).
- **`GET /api/admin/ia/fuentes`**: el mismo estado en JSON, más el estado
  del descubrimiento de OpenCode y la pausa configurada.
- El usuario, cuando no hay ninguna fuente, ve solo el texto configurable
  (`config.json → texto_ia_fallo`); nunca un 429, una clave ni un stack.
