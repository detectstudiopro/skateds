# Taxonomía del Reglamento — resolución de la inconsistencia

**Fecha:** 2026-10-04 · **Estado: IMPLEMENTADO y verificado** (v2.11.3).

Las secciones 1-6 son el análisis previo; la **sección 7** es lo que se hizo y cómo
se comprobó. Las dos siguen porque una explica el porqué de la otra.

Resuelve el punto 5 del encargo: *«Precisión, Show y PAL no están necesariamente
en el mismo nivel conceptual»*.

## 0. Qué autoridad se usa, y por qué

Dos fuentes públicas, consultadas el **04-10-2026**:

1. **Índice de documentos oficiales «Artistic Technical Rules 2027»** de World
   Skate: <https://www.worldskate.org/artistic/about/regulations/category/1783-artistic-technical-rules-2027.html>
2. **Menú público de Rankings** de la misma sección, que es la lista oficial de
   categorías de competición.

Se usan porque **ya son la columna vertebral de los datos**: cada fichero
`reglamentos/2027/*.js` cita un documento oficial concreto (`Free 2027`,
`Pairs 2027`, `Dance 2027`, `Solo Dance 2027`, `Quartets 2027`, `Show 2027`,
`Precision 2027`, `Inline 2027`). La jerarquía sale de ahí; **no se crea ninguna
categoría que las fuentes no nombren**.

## 1. El problema, con nombres reales

Las 8 modalidades registradas en `m.modalidades` y de dónde sale cada una:

| Clave | Nombre en MDS | Documento oficial del que salen sus datos |
|---|---|---|
| `libre` | Libre | Free 2027 |
| `parejas` | Parejas Artísticas | Pairs 2027 |
| `parejas_danza` | Parejas Danza | Dance 2027 |
| `solo_danza` | Solo Dance | Solo Dance 2027 |
| `cuartetos` | Cuartetos | Quartets 2027 |
| `show` | Shows | Show 2027 |
| `precision` | Precisión | Precision 2027 |
| `pal` | PAL (Patinaje artístico en línea) | **Inline 2027** |

Tres cosas no encajan:

- **`pal` se llama así en la app pero su documento se llama «Inline».** Y al lado
  está `precision`, que sale de «Precision». Con esos dos nombres, un usuario
  no puede saber que son **dos documentos distintos y por tanto dos disciplinas
  hermanas**, no una variante de la otra.
- **Los nombres mezclan idiomas y número:** «Parejas Artísticas» (español),
  «Solo Dance» (inglés), «Shows» (inglés y plural).
- **En el lado autonómico hay 7 claves que no son 7 disciplinas.**

## 2. Jerarquía propuesta

```
Temporada 2027
│
├─ Normas comunes                              ← transversales: NO son disciplinas
│    General 2027 · Elements Value 2027 · Promotional 2027
│    Style Dance Medleys 2027 · Dance and Solo Dance Book 2027
│
└─ Disciplinas                                 ← un documento oficial = una disciplina
     Free 2027      → Libre
     Pairs 2027     → Parejas Artísticas
     Dance 2027     → Parejas Danza
     Solo Dance 2027→ Solo Dance
     Quartets 2027  → Cuartetos
     Show 2027      → Shows
     Precision 2027 → Precisión
     Inline 2027    → Inline (PAL)
```

**Regla de nombre:** cada fila se rotula con el **documento oficial** a la
izquierda y el **nombre en España** a la derecha. Así se ve de un vistazo que
Inline y Precisión son hermanos, porque son dos documentos. No se inventa nada:
los dos nombres ya existen, uno en la fuente internacional y otro en el dato
español.

## 3. Las dos distinciones honestas que sí se pueden hacer

### 3.1 ¿Tiene competición en World Skate?

Leído del menú público de Rankings (04-10-2026). Esto **no es una categoría
inventada**: es un hecho sobre si existe o no una categoría de competición oficial.

**Sí aparecen en Rankings:** Free Skating · Pairs · Couple Dance · Solo Dance ·
Quartets · **Small Show** · **Large Show** · Precision · Junior Group

**No aparece:** Inline

Consecuencia: Inline/PAL lleva un distintivo del tipo *«solo reglamento: en el
menú de rankings de World Skate no aparece categoría de competición para Inline»*.
Eso explica por qué PAL tiene 3 federaciones con niveles pero ningún dato de la
RFEP y ningún contenido de campeonato mundial.

### 3.2 Show son dos, no una

Las categorías oficiales son **Small Show** y **Large Show**. Y MDS **ya tiene esa
separación en los datos**: en la nomenclatura RFEP §7.7, `SWG` = Grupo Show
Grandes y `SWP` = Grupo Show Pequeños.

Propuesta: que Show deje de ser una hoja y muestre sus dos subcategorías oficiales
como hijas, con esos mismos tags. No es inventar: están en el propio dato.

### 3.3 Dos federaciones autonomy más que no aparecen

El menú de Rankings incluye **«Ranking Junior Group»** y MDS no tiene ninguna
modalidad de grupo. Se anota como **hueco conocido**, no se crea la modalidad.

## 4. El lado autonómico: 7 claves que no son 7 disciplinas

Claves reales encontradas en `reglamentos/2027/autonomicas.js`:

| Clave | Qué es realmente | Disciplina canónica |
|---|---|---|
| `lliure` | niveles de Libre | `libre` |
| `parejaias` | niveles de Parejas Artísticas | `parejas` |
| `solo_danza` | niveles de Solo Dance | `solo_danza` |
| **`solo_dance`** | **lo mismo, otro nombre** | `solo_danza` |
| `pal` | niveles de Inline | `inline` |
| `show` | niveles de Show | `show` |
| **`categorias`** | **mínimos de TVP por edad** | — ninguna |
| **`xou`** | programa escolar catalán | — ninguna |
| **`planned`** | cómo se entrega el Planned Program | — ninguna |
| **`nota`** | texto de la federación | — ninguna |

Las cuatro últimas son **hermanas de las disciplinas pero no son disciplinas**.
Propuesta: una tabla aparte titulada *«Programas propios de la federación»*, con
`categorias`, `xou` y `planned`, y `nota` fuera del recuento por completo.

### Tabla de alias (normalización, no invención)

```
libre       ← lliure            (11 federaciones)
parejas     ← parejaias         (4)
solo_danza  ← solo_danza, solo_dance   (3 en total)
inline      ← pal               (3)
show        ← show              (1)
```

**Recuento real de niveles por disciplina** (suma 107):

| Disciplina | Reglas musicales | Programas | Categorías con duración | Federaciones | Niveles |
|---|---|---|---|---|---|
| Libre | 5 | 2 | 12 | 11 | **65** |
| Parejas Artísticas | 5 | 2 | 12 | 4 | **16** |
| Parejas Danza | 7 | 2 | 11 | 0 | 0 |
| Solo Dance | 7 | 2 | 7 | 3 | **15** |
| Inline (PAL) | 4 | 2 | 11 | 3 | **10** |
| Cuartetos | 4 | 1 | 3 | 0 | 0 |
| Shows | 4 | 1 | 3 | 1 | **1** |
| Precisión | 5 | 1 | 2 | 0 | 0 |
| | **41** | | | | **107** |

Los 11 niveles que faltan hasta 118 son los de `categorias` (Madrileña 1,
Valenciana 5, Aragonesa 5): 107 + 11 = 118, que es lo que dice la pantalla de
Rangos. Cuadra.

## 5. Seis defectos reales que ha destapado esto

No sonesthetics. El primero **afecta a Validación**.

### 5.1 🔴 `MUS-01` no se aplica a PAL — la regla no llega

`general.js` declara la regla de la narración (máx. 2 veces, 10 s) con
`aplicable_a: [... "precision", "inline"]`. Pero la modalidad registrada se
llama **`pal`**, no `inline`. La clave `inline` **no existe**, así que la regla
**no se está aplicando a Inline/PAL** aunque la fuente (General 2027 §3.10) la
dice para todas.

*Arreglo:* `inline` → `pal` en `aplicable_a`, y renombrar la clave como aquí.

### 5.2 🟠 `solo_danza` y `solo_dance` son la misma disciplina con dos claves

`solo_danza` la usan Galega y Vasca; `solo_dance` la usa la Catalana (5 niveles).
Cualquier recuento por clave se deja 5 niveles fuera sin avisar.

*Arreglo:* la tabla de alias de arriba, sin tocar el dato: se normaliza al leer.

### 5.3 🟠 `categorias` es una tabla hermana de las disciplinas, y con 3 formas

No es una disciplina: son **mínimos de TVP por edad**. Y su forma cambia según la
federación:

| Federación | Forma |
|---|---|
| Cántabra | objeto con `minimos_tvp` (7 entradas) |
| Madrileña | `array(1)` |
| Valenciana | `array(5)` |
| Araguesa | `array(5)` |

*Arreglo:* moverla a su tabla y darle una forma única.

### 5.4 🟠 `general.js` no registra 4 documentos oficiales que sí existen

Faltan en la lista de fuentes: **Inline 2027**, Elements Value 2027,
Promotional 2027 y Dance and Solo Dance Book 2027.

El primero importa de verdad: **los datos de PAL citan «Inline 2027», un
documento que la app no lista como fuente.** En «Fuentes oficiales» no aparece
de dónde salen los datos de PAL.

### 5.5 🟡 `show` es una sola caja para Small Show y Large Show

Ya está en los datos (§7.7: `SWG`, `SWP`). Falta exponerlo.

### 5.6 🟡 Falta la modalidad de grupo (`Ranking Junior Group`)

Existe en el menú oficial de Rankings y MDS no la tiene. **Se anota como hueco**;
no se crea nada.

## 6. Qué NO se ha hecho

- No se ha creado ninguna categoría, modalidad ni fuente.
- No se ha tocado ningún fichero de `reglamentos/`. Esto es solo el diseño.
- No se ha implementado nada del mapa. La app sigue con las 19 píldoras.
---

## 7. Implementación (2026-10-04) — v2.11.3

**Estado: hecho y verificado.** Lo que se decidió queda así:

| Punto | Cómo está resuelto | Dónde |
|---|---|---|
| 1. Clave interna `pal` | Se **mantiene `pal`**. No hay migración. `inline` es alias y resuelve a `pal`, así que nobody puede crear una disciplina fantasma por escribirlo mal. El documento oficial («Inline 2027») y el nombre mostrado («Inline (PAL)») van al lado de la clave, sin que uno tape al otro. | `taxonomia.js` `ALIAS` |
| 1. MUS-01 no llegaba a PAL | Corregido: `aplicable_a` usa `pal`. Antes ponía `inline`, que no era ninguna clave, y la regla nunca se aplicaba. | `reglamentos/2027/general.js` |
| 2. `solo_dance` → `solo_danza` | Alias. Los **5 niveles de la Catalana** se suman a los 12 de Galega y Vasca: **15 en total, en 3 federaciones**. Comprobado con una prueba que falla si se pierden. | `taxonomia.js` `nivelesDe` |
| 3. Show | Muestra sus dos categorías oficiales, leídas de los tags `SWP`/`SWG` de §7.7. No están escritas en el código. | `taxonomia.js` `subcategoriasShow` |
| 4. `categorias` no es disciplina | Se lee en las **tres formas** que tiene (objeto con `minimos_tvp`, objeto con edades como claves, array de filas) sin perder nada. Sus 11 filas se cuentan aparte: **107 niveles de disciplina + 11 requisitos por edad = 118**. | `taxonomia.js` `normalizarCategorias`, `programasPropios` |
| 5. Documentos faltantes | Registrados los cuatro con su URL real, verificada en el índice oficial el 04-10-2026. | `reglamentos/2027/general.js` |
| 6. Ranking Junior Group | **No se crea.** Queda documentado como hueco oficial, en la propia pantalla. | `app.js` `mapa.huecoGrupo` |
| 7. Mapa P3+P2+P7 | Implementado. | `app.js` `pintarIndiceReglamento` |

### Los tres avisos

No son un texto escrito: `taxonomia.avisos()` los **deduce de los datos**.

1. La RFEP no ha publicado la temporada → del índice (`rfep.estado === "pendiente"`).
2. Las Balears: documento de 2018 sin vigencia confirmada → la federación con `niveles.estado === "pendiente"`.
3. FPCV (Valenciana): nomenclatura sin confirmar → el pendiente que dice que no se sabe si delega.

Si algún día dejan de cumplirse esas condiciones, los avisos desaparecen solos.

### Los 13 documentos

**13 con descarga** = 8 documentos de disciplina + 5 normas comunes:

- Disciplinas (1 cada una): Free 8971 · Pairs 8974 · Dance 8969 · Solo Dance 8979 · Quartets 8977 · Show 8978 · Precision 8975 · **Inline 8973**
- Comunes: General 8972 · Style Dance Medleys 8980 · Promotional 8976 · Dance and Solo Dance Book 8986 · Dance and Solo Dance Book «Dances ONLY» 8970

**Y uno más que está listado sin descarga:** *Elements Value 2027* aparece con título en el índice oficial pero **sin enlace a PDF**. Se registra apuntando al índice y se dice; **no se le inventa una URL de descarga**. Por eso hay 13 con descarga y 14 títulos registrados.

### Qué NO cambia: 72 / 118 / 158 / 32

Estos números son de la pantalla de Rangos y **son filas de rango**, no documentos ni disciplinas:

| Número | Qué es exactamente |
|---|---|
| **72** | combinaciones **modalidad × programa × categoría** con duración publicada en los documentos nacionales |
| **118** | filas de nivel autonómico: **107 de disciplina + 11 requisitos por edad** |
| **158** | filas confirmadas (72 + 118 − 32) |
| **32** | filas pendientes |

La pantalla de Rangos **no se ha tocado**: sigue enseñando las 190 filas, incluidas las 11 de requisitos por edad, porque son datos reales con su texto y sus tiempos. Lo que cambia es que **el mapa ya no las cuenta como una disciplina más**: por eso el mapa dice «107 niveles de disciplina · 11 requisitos por edad», y las 11 salen aparte.

### Verificación

- `herramientas/taxonomia_prueba.js`: **76/76**, y es la 6.ª suite obligatoria de `verificar.py`.
- Las otras cinco siguen igual: tempo 23/23 · reloj 90/90 · validación 24/24 · montaje 78/78 · editor 144/144.
- Recorrido real en navegador: los 13 pasos, con ida y vuelta.
- 380 px: sin desbordamiento, conmutador usable, franja compacta.

### Una diferencia con el boceto

El boceto dibujaba las temporadas sin datos como «2025 · 2026 · 2028». **En la app solo aparece 2026**, porque el índice solo tiene 2027 y 2026: 2025 y 2028 no existen en los datos y ponerlas habría sido inventarlas.
