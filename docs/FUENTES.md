# MusicDetectStudio — Fuentes reglamentarias

Todas consultadas el **2026-10-02**. Nada de este listado se ha inventado;
lo no confirmado queda marcado como pendiente en los datos y en la UI.

## World Skate (internacional) — temporada 2027 ✅ publicado

- **Artistic Technical Rules 2027 (UPDATE: JULY 2026)**
  https://www.worldskate.org/artistic/about/regulations/category/1783-artistic-technical-rules-2027.html
  - PDFs por disciplina descargables desde la categoría
    (`?download=8971` … `?download=8980`).
  - Estado: **oficial publicado**. Es la fuente principal de
    `reglamentos/2027/`.
  - De él se han extraído y cargado: duraciones por
    categoría/programa (Libre corto/largo, Parejas, Style Dance,
    Solo Dance, Cuartetos, Shows, Precision), reglas musicales
    MUS-01…MUS-08, límite narración (2×10 s), retraso música→primer
    movimiento (10 s; 15 s Shows/Cuartetos), BPM ±2 en danzas
    obligatorias, temas/medley y BPM ±2 del Pattern Dance.

### Ítems NO confirmados (codificados como `pendiente_confirmacion` / `pendiente`)

| Ítem | Situación |
|---|---|
| Duración Free Dance Parejas/Parejas Danza ↔ categoría (corto) | mapeo categoría→duración por confirmar en el PDF de danza |
| Duración Solo Dance estilo libre | pendiente de confirmación |
| Requirements Document 2027 (tema anual + BPM obligatorio) | no localizado en la página |
| Dance and Solo Dance Book 2027 (BPM oficial por danza) | no localizado |

La app muestra ⚠ en estos casos: **no valida** con datos no confirmados.

## RFEP / FEP (España) — 2027 ✅ traducciones localizadas

- Reglamentos y bases: https://fep.es/federacion/reglamentos
  - Estado a 2026-10-02: la página pública solo anuncia bases **T-2026**,
    pero el ajax `POST /ajax/competicions-resultats-ajax.php` sí publica
    el evento **«REGLAMENTOS 2027» (id=673)**: bases T-2027 + 8
    reglamentos traducidos (general, cuartetos, inline, libre, parejas
    danza, show, solo dance). Descargados en `mds_e2e/rfep_trad_2027/`.
  - **Faltan**: traducciones de PAREJAS y PRECISION (pendiente).
  - Evento **«Documentación Oficial» (id=647)**: content sheets RFEP,
    plantillas, hojas de inscripción, etc. (18 documentos).

## Content Sheets (World Skate) — ✅ publicados

- Índice oficial: https://www.sk8info.org.au/contentsheets.html
  (16 hojas; **ninguna de Shows** → pendiente).
- Copias locales byte-idénticas en `content-sheets/` + `manifest.json`
  (sha256, fechas «Updated» oficiales, urls). **No modificar**: MDS solo
  rellena sus campos.
- Circular RFEP CIR039 (content sheets): `mds_e2e/rfep_cir039_content_sheets.txt`.
- Mapeo modalidad→hoja en `reglamentos/2027/nomenclatura.js`
  (`rfep.planned.content_sheets.mapeo`).

## Consulta automática (botón «Cargar reglamentos nuevos»)

- `servidor.py` hace de **proxy local** (las fuentes no envían CORS):
  `/api/proxy`, `/api/proxy_lote` (solo dominios oficiales allowlist),
  `/api/sheet_instalar` (hoja byte-idéntica + sha256), `/api/descargar`
  (guarda en `reglamentos/nuevos/`).
- Compara con el registro de `localStorage` (`mds.consulta_fuentes`):
  primera consulta = registro; siguientes = novedades. Si una fuente no
  se pudo consultar, lo dice: nunca «sin novedades» sin haber mirado.

## Temporada 2026 🕓 listada sin datos

- World Skate: https://www.worldskate.org/artistic/about/regulations.html
- Cargada en la UI como «listada, datos pendientes»: el motor muestra
  «sin datos» y no inventa nada.

## Cómo se versiona

- `reglamentos/indice.js` solo lista temporadas (id, estado, fuente,
  fecha de consulta, ficheros). Los datos viven en
  `reglamentos/<año>/*.js`, cada bloque con `fuente`, `fecha_verificacion`
  y `estado`.
- Cada `rango()` del motor devuelve el estado explícito y la fuente, y la
  UI la muestra junto al dato.
