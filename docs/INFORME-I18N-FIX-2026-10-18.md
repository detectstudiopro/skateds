# Informe final — Corrección definitiva de textos que no cambian de idioma

## Versión inicial y final

- **Inicial:** 6.1.8
- **Final:** **6.1.10** (coherente en `version.txt`, `sw.js`, `index.html`)

---

## FASE 1 — Reproducción y localización

### 1. Música: «Si tienes canciones y idea, ambas conviven…»

**Causa real:** El elemento en `index.html:290` tenía **solo** `data-i18n-html` y **no**
`data-i18n`. El selector de `aplicar()` es `document.querySelectorAll("[data-i18n]")`,
así que ese párrafo nunca entraba en el bucle y su HTML quedaba con el español original.

**Corrección:** Añadido `data-i18n="musica.cAyuda"` (junto al `data-i18n-html` ya
existente). Lo mismo para el aviso de Safari (`safari.importacion`), que tenía el mismo
defecto.

### 2. Editor musical: secuencia de atajos de marcadores

**Causa real:** Los botones «Inicio / Pasos / Salto / Pirueta / Cambio de ritmo / Final»
se creaban una sola vez dentro de `init()` y nunca se volvían a pintar al cambiar de
idioma. Además, el navegador servía una versión de los diccionarios cacheada por el
service worker con valores antiguos.

**Corrección:** La población de los botones se extrae a una función propia
(`pintarMarcasRapidas()`) que se llama tanto desde `init()` como desde el listener de
cambio de idioma (`MDS.i18n.alCambiar`). Los diccionarios de los cuatro idiomas ya
tenían las claves (`tipo.inicio`, `tipo.pasos`, `tipo.salto`, `tipo.pirueta`,
`tipo.cambioRitmo`, `tipo.final`); se añadió `tipo.cambioRitmo` en catalán, gallego y
euskera.

### 3. Editor musical: aviso de marcadores vacío

**Causa real:** El mensaje («Todavía no hay marcadores…») se pinta con `T_()` dentro de
`pintarListaMarcadores()`, pero esa función no se ejecutaba al cambiar de idioma
(al contrario que `renderAll()`, que sí se llamaba).

**Corrección:** Añadido `pintarListaMarcadores()` al listener de cambio de idioma del
editor, junto a `renderAll()` y `listarComposiciones()`.

### 4. Composición: aviso de propuestas de adaptación

**Causa real:** Dos funciones generaban el aviso sin el atributo `data-i18n`
(`pintarPropuestasAdapt` y el `onclick` de «Adaptar» cuando no hay fragmentos). Una vez
generado el HTML sin el atributo, `aplicar()` no podía encontrar el párrafo para
traducirlo. Además, `pintarPropuestasAdapt` no era accesible desde la lista de
repintado (estaba dentro del IIFE de `app.js`, no en `window`).

**Corrección:**
- Añadido `data-i18n="composicion.propuestasVacio"` y
  `data-i18n="composicion.anadirPrimero"` a los párrafos generados.
- Expuesta `window.pintarPropuestasAdapt` para que la lista de repintado la encuentre.

---

## FASE 2 — Traducciones verificadas

Todas las claves existen en los cuatro idiomas. Valores comprobados en navegador:

| Clave | es | ca | gl | eu |
|---|---|---|---|---|
| `musica.cAyuda` | Si tienes canciones… | Si tens cançons… | Se tes cancións… | Kantuak eta ideia… |
| `composicion.propuestasVacio` | Pulsa «Adaptar»… | Prem «Adaptar»… | Preme «Adaptar»… | Sakatu «Egokitu»… |
| `em.marcadoresVacio` | Todavía no hay marcadores… | Encara no hi ha marcadors… | Aínda non hai marcadores… | Oraindik ez dago markatzailerik… |
| `tipo.pasos` | Pasos | Passos | Pasos | Pausoak |
| `tipo.salto` | Salto | Salt | Salto | Saltoa |
| `tipo.pirueta` | Pirueta | Pirueta | Pirueta | Pirueta |
| `tipo.cambioRitmo` | Cambio de ritmo | Canvi de ritme | Cambio de ritmo | Erritmo aldaketa |
| `tipo.inicio` | Inicio | Inici | Inicio | Hasiera |
| `tipo.final` | Final | Final | Final | Amaiera |

No se ha añadido ninguna clave nueva para las cuatro cadenas del encargo (ya existían);
solo se añadió `tipo.cambioRitmo` en ca/gl/eu (en español ya estaba).

---

## FASE 3 — Pruebas de regresión (navegador real, Chromium)

Ciclo completo es → ca → eu → gl → es, sin recargar la página:

| Elemento | es | ca | eu | gl | es (2.ª) |
|---|---|---|---|---|---|
| Música · ayuda C | Si tienes… | Si tens… | Kantuak… | Se tes… | Si tienes… |
| Composición · propuestas vacías | Pulsa «Adaptar»… | Prem «Adaptar»… | Sakatu «Egokitu»… | Preme «Adaptar»… | Pulsa «Adaptar»… |
| Editor · atajos de marcador | Inicio/Pasos/… | Inici/Passos/… | Hasiera/Pausoak/… | Inicio/Pasos/… | Inicio/Pasos/… |
| Editor · marcadores vacíos | Todavía no hay… | Encara no hi ha… | Oraindik ez dago… | Aínda non hai… | Todavía no hay… |

Los cuatro textos concretos del encargo cambian de idioma correctamente, incluidos
cambios consecutivos y vuelta al idioma original.

---

## FASE 4 — Validaciones técnicas

| Prueba | Resultado |
|---|---|
| `node --check` (112 JS) | 112/112 |
| `verificar.py` | **0 FALLO** |
| Claves por idioma | es 2222 · ca 2240 · gl 2222 · eu 2240 |
| Duplicadas / vacías | 0 en los cuatro |

---

## FASE 5 — Cierre

### Archivos modificados

- `index.html` — `data-i18n` añadido a `musica.cAyuda` y `safari.importacion`.
- `js/app.js` — `data-i18n` en los dos párrafos generados de Composición;
  `window.pintarPropuestasAdapt` expuesta.
- `js/editor-musical-ui.js` — `pintarMarcasRapidas()` extraída; añadidas
  `pintarMarcasRapidas()` y `pintarListaMarcadores()` al listener de idioma.
- `js/i18n/dic_ca.js`, `dic_gl.js`, `dic_eu.js` — `tipo.cambioRitmo` añadido.

### Copias de seguridad

- `versiones/i18n_fix_20261018_223510/` — antes de las correcciones.
- `versiones/i18n_fix2_20261018_230932/` (9 ficheros) — cierre.

### Verificación en navegador

- **Sí**, se verificó el cambio de idioma en navegador real (Chromium), con cambios
  consecutivos entre los cuatro idiomas y vuelta al original, sin recargar la página.

### Cadenas pendientes

- Las ~500 cadenas hardcodeadas restantes en código (fuera del alcance de este encargo,
  documentadas en informes anteriores).
- El contenido oficial de los reglamentos se conserva en su idioma original.

### Sin despliegue en Raspberry Pi. Sin commits.