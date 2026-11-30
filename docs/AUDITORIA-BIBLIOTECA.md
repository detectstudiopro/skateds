# Auditoría previa — Biblioteca musical externa, reproducción, montaje, diálogos

**Fecha:** 2026-10-04 · **Línea base congelada:** v2.11.3 (desplegada y validada
en la Raspberry). **Backup previo:** `versiones/biblioteca_20261004_125628`
(80 ficheros, 1,8 MB).

Este documento es la auditoría obligatoria previa a tocar código. No se ha
modificado ningún fichero de la aplicación al escribirlo.

---

## 0. El hallazgo que condiciona el encargo: **no hay ninguna URL de Google Drive**

La especificación llega con el marcador `[URL REAL DE LA FUENTE EXTERNA
PROPORCIONADA POR EL USUARIO]` sin sustituir. Se buscó en todo el proyecto:

```
grep -rn "drive.google|docs.google|dropbox|onedrive|box.com"  (excluyendo versiones/)
→ 0 coincidencias
```

También se revisaron `docs/FUENTES.md`, `docs/ESTADO.md`, `docs/ARQUITECTURA.md`,
la configuración del servidor y los ficheros de datos.

**Consecuencia, y es deliberada:** no se inventa ninguna URL (§3, §12, §40).
La fuente externa se implementa **completa y configurable**, con el adaptador de
Google Drive escrito y probado, pero con la URL **sin rellenar**. La pantalla lo
dice con claridad y **MDS funciona igual sin ella**: sin fuente, la biblioteca
externa aparece vacía y el resto de la aplicación no se entera.

Rellenarla es una operación de una línea, en un solo sitio (configuración), sin
tocar motores. Eso es justo lo que pide §3 y §25.

---

## 1. Mapa de arquitectura — qué existe y qué falta

```
  FUENTE EXTERNA (configurable, abstraída)
        │  ← FALTA: adaptador + máquina de estados
        ▼
  ADAPTADOR DE FUENTE
        │  ← FALTA: js/motores/fuente.js
        ▼
  INVENTARIO / REFERENCIA (+ snapshots)
        │  ← FALTA: js/motores/biblioteca.js
        ▼
  BIBLIOTECA  (Biblioteca externa │ Mis músicas)
        │  ← FALTA: sección de UI
        ▼
  PROYECTO  (guarda REFERENCIA, nunca el archivo)
        │  ✅ existe: js/proyecto.js (localStorage + IndexedDB)
        ▼
  RELOJ MUSICAL  (fuente única de verdad)
        │  ✅ existe: js/motores/reloj.js — NO SE TOCA
        ▼
  EDITOR / MONTAJE / REPRODUCCIÓN
             ⚠ aquí está el agujero real: el corte se calcula, no suena
```

### Lo que ya existe y se reutiliza (no se duplica)

| Pieza | Ruta | Estado |
|---|---|---|
| Reloj musical (contrato v1) | `js/motores/reloj.js` | ✅ **intacto**. 90/90 pruebas |
| Detector de tempo | `js/motores/tempo.js` | ✅ puro, sin DOM, mide en Node |
| Análisis Web Audio | `js/motores/analisis.js` | ✅ `analisis.analizar(arrayBuffer)` |
| Montaje (log de operaciones) | `js/motores/montaje.js` | ✅ calcula el plan. **870 líneas, Node-safe, cero audio** |
| Editor (cursor, zoom, selección) | `js/motores/editor.js` | ✅ **no tiene BPM propio**: recibe el reloj por llamada |
| Render offline + WAV + MP3 | `js/motores/exportacion.js` | ✅ pero **solo entiende `composicion.js`** |
| Onda | `js/motores/forma_onda.js` | ✅ resume picos, **solo en RAM**, sin API de rango |
| Audio del usuario | `js/proyecto.js` → IndexedDB `mds_audio` | ✅ **nunca sube a la Pi** (`backup.py:78` lo excluye) |
| Proyecto | `js/proyecto.js` | ✅ JSON en localStorage, por usuario |
| Copias de seguridad | `backup.py` | ✅ excluye `.mp3/.wav/…` explícitamente |

---

## 2. El agujero real: **el montaje se calcula pero no suena**

Cinco piezas faltan, todas cliente (la Pi no las toca):

1. **Traductor montaje → offsets.** No existe el equivalente a
   `composicion.offsets()` para `montaje.estado(m)`. Los dos modelos son
   incompatibles: `composicion` usa `temaId/inicio/fin/solape` implícito;
   `montaje` usa `fuente.id/ini/fin/solape/silencioso/vol/t0`.
2. **`exportacion.renderizar()` no puede faithfulness-renderizar un montaje:**
   ignora `vol` (la rampa va a 1 fijo), no sabe silencear (`silencioso`) y no
   aplica el solape. Le haría falta un hermano, no una sustitución.
3. **El reproductor del editor no existe.** `editor.reproducir()` (`editor.js:105`)
   solo pone `e.sonando = true`. `edIntentarSonido` (`app.js:2447`) es **código
   muerto**: su único call-site le pasa `false` (`app.js:2416`), y además apunta a
   `MDS.motores.tema`, que es el conmutador **claro/oscuro** (`tema.js:86-91`) y no
   tiene `reproducir`/`parar`. El `catch` vacío se tragaría el `TypeError`.
4. **La onda del editor nunca se alimenta.** `ed.bufferOnda` se declara
   (`app.js:1890`) y se lee (`app.js:3063`), y **no se asigna en ningún sitio**:
   `edIntentarCargarOnda()` siempre sale por su retorno temprano. El texto de
   reserva («aparece al reproducir») es **falso**.
5. **Los botones de exportar apuntan al subsistema viejo.** `btn-exportar-audio`
   (`index.html:535`) exporta `p.composicion`, nunca un montaje.

**Un solo reproductor ya existe** (`ctxPlay`/`srcPlay`, `app.js:5527`) y lo
comparten dos rutas que se pisan. No hay que crear un segundo: hay que
encajar el tercero.

---

## 3. `alert` / `confirm` / `prompt` — recuento real y clasificación

**Cuentas reales en código vivo: 66**, no 72.

| Fichero | alert | confirm | prompt |
|---|---|---|---|
| `js/app.js` | 37 | 6 | 1 |
| `js/motores/roles.js` | 10 | 4 | 0 |
| `js/motores/admin_datos.js` | 5 | 2 | 1 |

Los 72 exactos están en `despliegue-pi/mds/js/` (copia obsoleta ya desplegada,
sin `?v=` en sus `<script>`). `versiones/` tiene >400. `index.html`,
`css/estilo.css` y `herramientas/` tienen **0**.

### Lo que ya existe para reutilizar (no hay que inventar nada)

| Sistema | Ruta | API |
|---|---|---|
| Toast del editor | `app.js:2324` | `edAviso(texto, esError)` — auto-desvanece a 6 s |
| **Pregunta en página con callback** | `app.js:5418` | `_preguntarRestablecer(que, alConfirmar)` — **con el comentario de diseño que lo pide**: *«Nada de «¿seguro?» del navegador: la pregunta se hace en la propia página, con una línea y dos botones»* |
| Aviso persistente del admin | `roles.js:151` | `ponerAviso(texto, esError)` — sobrevive al repintado |
| Aviso doble (bloque + general) | `roles.js:898` | `avisoAdmin(destino, texto, esError)` |
| Patrón «¿…? + Sí / Cancelar» | `roles.js:1091`, `1279`, `1324` | **3 copias, una rota** |

No existe `<dialog>`, `showModal`, `.modal`, overlay ni toast genérico. **No hay
que crear un sistema de diálogos nuevo: hay que generalizar el que ya está
escrito y probar que funciona.**

### Riesgos categoría C (prioridad alta)

| | Ruta:línea | Qué hace | Por qué C |
|---|---|---|---|
| **C1** | `roles.js:1070` | **Bloquear usuario en UN clic, sin ninguna confirmación** | Deja al usuario fuera de su sesión al instante. Botón `mini` de 12 px pegado al de cambiar clave. **El caso más grave** |
| **C2** | `roles.js:1091` | «Borrar usuario» | **ROTO**: `#us-confirmar` no existe en ningún sitio → `if (!caja) return;` aborta siempre. El botón no hace nada, sin error. El admin cree que borró y no borró |
| **C3** | `roles.js:1279` | Revocar clave Pro | Irreversible, sin lista de afectados, y **descarta la respuesta del servidor** (`.then()` sin `r.json()`) |
| **C4** | `roles.js:788` | Borrar **TODOS** los proyectos compartidos | Borrado masivo, sin decir cuántos ni de quién |
| **C5** | `roles.js:776` | Borrar el proyecto de un usuario | Borra datos de un tercero |
| **C6** | `app.js:6158` | Cerrar sesión | **El `.catch` redirige igual aunque el POST falle** → el usuario cree que salió y la cookie sigue viva |
| **C7** | `app.js:5992` | Borrar proyecto + audio | Irreversible; el texto solo menciona la música, no fragmentos/composición/validación |
| **C8** | `app.js:1306` | Consentimiento de privacidad para compartir | Texto largo de 6 líneas dentro de un `OK/Cancel` genérico |
| **C9** | `app.js:1618/1626` | Borrar música en uso | Deja fragmentos apuntando a nada → rompe reproducción y exportación |
| **C10** | `roles.js:883` · `admin_datos.js:187/251` | Borrar capas de datos | Irreversible; el de `roles.js:883` **no muestra ningún resultado** |

Además **2 `prompt`**: `app.js:896` (abrir proyecto por número → `<select>`) y
`admin_datos.js:238` (**ID de una regla musical por prompt** → `<input>`).

**i18n:** solo **2 de 66** mensajes están traducidos. `roles.js` y
`admin_datos.js` **no usan i18n en absoluto**.

---

## 4. Estado del punto 27

| Punto | Estado real |
|---|---|
| 27.1 detector BPM | ✅ sintético 23/23 · **7/7 sobre audio real** (150/100/120/90/180/60/200 BPM, error ≤0,9) · ❌ **`biblioteca/musical.json` tiene `"reales": []`** → el punto **no se puede dar por bueno** |
| 27.2 BPM manual | ✅ en pantalla + regla REG-07 (validación falla si pone `automatico` sobre dato humano) |
| 27.3 cambio de compás | ❌ sin empezar. El reloj lo admite (`COMPAS_MIXTO`); detectarlo es otro trabajo |
| 27.4 más compases | ❌ sin empezar. `tempo.js` solo construye 3/4 y 4/4 |
| 27.5 segmentos de tempo | ❌ sin empezar. `reloj.js` **ya admite la sucesión de segmentos** (`normalizarSegmentos`); falta que el detector la produzca |

Punto importante: `reloj.js` **ya tiene el modelo** de lo que 27.5 necesita. El
trabajo sería en `tempo.js`/`analisis.js`, no en el reloj.

---

## 5. Decisiones de arquitectura tomadas

### 5.1 La fuente externa: URL vacía, adaptador escrito

Google Drive queda como **fuente #1 y única dépendance de configuración**, no
estructural. Tipo de adaptador `gdrive_publico`: inventario por listado del
carpeta pública, descarga por el enlace oficial de Drive, **nunca** API privada,
nunca scraping agresivo. Si mañana se cambia a otra nube, se cambia la
configuración y **los motores no se tocan**.

Con la URL sin rellenar, el estado de la fuente es `NO_CONFIGURADA` y la app
funciona igual. **Nada de lo demás depende de ello.**

### 5.2 «Usar en proyecto» ≠ «Descargar música»

- **«Usar en proyecto»** crea una **referencia**: nombre, fuente, identificador
  externo, referencia y metadatos. **No descarga nada.** El proyecto no contiene
  archivo de audio.
- **«Descargar música»** es una acción independiente, con el aviso literal
  exigido por §9, que **nunca** se dispara por usar una canción en un proyecto y
  **nunca** va en segundo plano. El archivo aterriza en el **dispositivo del
  usuario**, por el navegador. Ni la Pi ni el repositorio lo tocan.
- Para que MDS **analice** una pista externa hace falta el archivo en el
  navegador. El camino honesto es: descargar → importar en «Mis músicas» →
  analizar. Si una fuente sí envía CORS, MDS la analiza directamente **en el
  cliente**. Si no lo envía, MDS **lo dice** y no lo esquiva (§10).

### 5.3 Procesamiento en el cliente

Análisis, onda, montaje, render y reproducción: **navegador**. La Pi guarda
datos, sirve la app, gestiona sesiones y reglamento. Nada de audio pasa por la
Pi salvo la descarga voluntary, y esa va del Drive al dispositivo del usuario.

### 5.4 Un solo reproductor

Se generaliza el patrón que ya está escrito (`_preguntarRestablecer`, `edAviso`)
a **una sola función** compartida por `app.js`, `roles.js` y `admin_datos.js`, con
i18n por `T()`. **No se crea un segundo sistema de diálogos.**

---

## 6. Plan de fases

| Fase | Qué | Riesgo |
|---|---|---|
| 1 | `montaje_audio.js` (puro, Node-testable) + `reproductor.js` + `exportacion.renderizarMontaje` + onda del editor + exportar el montaje + **diálogo único** + categoría C | Bajo: solo cliente, sin tocar datos |
| 2 | `fuente.js` + `biblioteca.js` + sección Biblioteca + «Usar en proyecto» + «Descargar música» + snapshots + configuración | Bajo: isolate; nada se guarda en la Pi |
| 3 | Música real: banco de pistas + comparación con Internet + clasificación | Medio: requiere pistas legítimas |
| 4 | Verificación total (6 suites + navegador) + documentación + despliegue | Controlado |

Nada de la fase 1 toca la Raspberry, ni los proyectos, ni el reglamento.