# Auditoría i18n — MusicDetectStudio

**Fecha:** 2026-10-05 · **Apartado del encargo:** 6 (i18n transversal) · **Versión:** 2.16.1

Herramienta: `herramientas/i18n_auditoria.py`. Solo lee, no toca nada, y se puede
volver a ejecutar cuando haga falta:

```bash
python3 herramientas/i18n_auditoria.py            # cifras
python3 herramientas/i18n_auditoria.py --markdown # tabla por fichero
python3 herramientas/i18n_auditoria.py --detalle  # línea a línea
```

## 1. Qué mira y cómo

Recorre `index.html` y `js/**/*.js` (menos los diccionarios y las bibliotecas de
terceros) y clasifica **cada cadena de texto que ve el usuario**:

| clase | significado |
|---|---|
| `con_clave` | ya se traduce: `data-i18n` en HTML o `T("clave", …)` en JS |
| `en_diccionario` | el español está escrito a pelo PERO ya existe como valor en `dic_es.js`: la traducción es sustituir la cadena por `T(clave)` |
| `hardcodeado` | texto de interfaz en español sin clave: **falta traducirlo** |
| `excluido` | lo que el encargo manda **no** traducir |

Para no equivocarse al leer el código, la herramienta:

- **quita comentarios** (y devuelve los mismos saltos de línea, para que el
  número de línea del informe sea el real);
- **quita los regex literales** (`replace(/[&<>"]/g, …)` del `esc()`): su
  comilla interna abría una cadena falsa y descolocaba toda la lectura;
- **escanea las cadenas carácter a carácter**, cerrando cada una con el MISMO
  tipo de comilla que la abrió (una regex de comillas emparejaba comillas de
  concatenaciones y devolvía trozos partidos);
- **recorre el HTML con una pila**, para atribuir cada texto a su elemento
  DUEÑO: `aplicar()` solo escribe el primer nodo de texto de cada elemento con
  `data-i18n`, así que la etiqueta de al lado no es la que cuenta
  (`<p data-i18n=…>a <em>b</em> c</p>`: el dueño es el `<p>`, no el `<em>`).

## 2. Cifras (2026-10-05)

| clase | cadenas |
|---|---:|
| `con_clave` | 5 |
| `en_diccionario` | 153 |
| `hardcodeado` | **592** |
| `excluido` | 424 |

- **claves usadas en el código: 457 · sin definir: 0**
- **equivalencia: 548 claves en cada uno de los 4 idiomas** (es, ca, gl, eu).

> De las 153 `en_diccionario`, se comprobó que **la inmensa mayoría son
> comparaciones de datos** (`=== "confirmado"`, `indexOf("pendiente")`…): no
> se deben traducir, porque se comparan con valores que vienen de los datos.
> En `js/app.js` eran 118 y **109 estaban en comparaciones**; solo 9 eran de
> pantalla.

## 3. Lo que queda por fichero

| fichero | sin traducir | ya en diccionario |
|---|---:|---:|
| `js/app.js` | 158 | 123 |
| `js/motores/roles.js` | 79 | 5 |
| `js/motores/validacion.js` | 55 | 0 |
| `js/motores/ia.js` | 33 | 2 |
| `js/motores/montaje.js` | 33 | 1 |
| `js/motores/ajuste_duracion.js` | 27 | 0 |
| `js/motores/cortes.js` | 27 | 0 |
| `js/motores/fuentes.js` | 14 | 12 |
| `js/motores/regulacion.js` | 15 | 2 |
| `js/motores/adaptacion.js` | 16 | 0 |
| `js/motores/marcadores.js` | 14 | 2 |
| `js/motores/reloj.js` | 14 | 0 |
| `js/motores/admin_datos.js` | 13 | 0 |
| `js/motores/separacion.js` | 13 | 0 |
| `js/motores/taxonomia.js` | 12 | 0 |
| resto (14 ficheros) | 82 | 9 |
| `index.html` | 1 | 0 |

## 4. Qué NO se traduce (por encargo)

Contenido del usuario · nombres propios · nombres de fichero · IDs · URLs ·
contenido externo · datos · identificadores técnicos.

En la práctica, la herramienta excluye además: selectores y clases CSS,
claves tipo `reglamento.temporada`, rutas y extensiones, tokens técnicos
(`GET`, `Content-Type`, `utf-8`, unidades como `s`, `KB`, `BPM`), cifras y
textos sin espacios ni acentos.

**`index.html` queda con 1 sola marca**: `Reglamento: —`, que es el texto de
**reserva** del pie (solo se ve si el JavaScript no llega a cargar).

## 5. Claves añadidas: 7, y solo las necesarias

Todas en los 4 idiomas. Ninguna más: lo demás se resolvía con claves que ya
existían.

| clave | es | ca | gl | eu |
|---|---|---|---|---|
| `composicion.ir` | Ir a Composición → | A Composició → | Á Composición → | Konposiziora → |
| `nav.estadoReglamento` | Reglamento: {r} | Reglament: {r} | Regulamento: {r} | Arautegia: {r} |
| `nav.estadoReglamentoCargando` | Reglamento: cargando {t}… | Reglament: carregant {t}… | Regulamento: cargando {t}… | Arautegia: kargatzen {t}… |
| `nav.estadoReglamentoElige` | Reglamento: elige temporada | Reglament: tria temporada | Regulamento: escolle tempada | Arautegia: aukeratu denboraldia |
| `nav.estadoReglamentoSinProyecto` | Reglamento: sin proyecto | Reglament: sense projecte | Regulamento: sen proxecto | Arautegia: proiekturik gabe |
| `nav.sinTemporada` | sin temporada | sense temporada | sen tempada | denboralirik gabe |
| `validacion.motorPie` | La validación objetiva no depende de esto. | La validació objectiva no depèn d'això. | A validación obxectiva non depende disto. | Baliozko balidapena ez dago honen araberan. |

Además se reutilizó una clave existente sin crear nada: el botón `Añadir` de
Coreografía pasa a usar `composicion.anadir` (mismo texto, misma función).

## 6. Fallos REALES encontrados por la auditoría y corregidos

1. **`musica.cAyuda` se veía con etiquetas y duplicado.** El valor del
   diccionario contiene `<em>y</em>`, pero el elemento usaba `data-i18n`, que
   escribe **texto plano**: en pantalla salía `…canciones <em>y</em> idea…`
   y además la frase repetida (se sustituía solo el primer nodo de texto y el
   resto seguía ahí). Arreglado con `data-i18n-html`, que ya existía en el
   motor. **Se veía mal hasta en español**, en cada arranque.
2. **El pie no cambiaba de idioma.** `refrescarPie()` no estaba en la lista de
   `MDS.i18n.alCambiar`, así que al pasar a catalán seguía diciendo
   «Reglamento: sin proyecto». Añadido `refrescarPie` a esa lista.
3. **Validación: perdía el hueco y la última frase no se traducía.**
   `aplicar()` reemplaza solo el primer nodo de texto, así que salía
   `Motor de IA:no configurado` (sin espacio) y
   `…no configurado. La validación objetiva no depende de esto.` en español
   aunque el idioma fuera euskara. El `<p>` ya no lleva `data-i18n`: la
   etiqueta va en su propio `<span>` (conserva el hueco) y la frase final en
   otro `<span>` con la clave nueva `validacion.motorPie`.
4. **`refrescarPie()` tapaba la traducción.** Escribía `"Sin proyecto"` y
   `"sin temporada"` a pelo, encima del `data-i18n` del HTML. Sustituidos por
   `T("nav.sinProyecto", …)` y `T("nav.sinTemporada", …)`.

## 7. Prueba REAL de los 4 idiomas (navegador)

Se recorre `es → ca → gl → eu` con `MDS.i18n.fijar()` y se exige el invariante
**«cada elemento con `data-i18n` muestra exactamente su traducción»**:

| comprobación | es | ca | gl | eu |
|---|---|---|---|---|
| elementos `data-i18n` comprobados | 215 | 215 | 215 | 215 |
| descuadres | **0** | **0** | **0** | **0** |
| marcadores `{…}` sin resolver | 0 | 0 | 0 | 0 |
| etiquetas visibles como texto (`<em>`, `</…>`) | 0 | 0 | 0 | 0 |
| `placeholder` mal | 0 | 0 | 0 | 0 |
| `document.documentElement.lang` | `es` | `ca` | `gl` | `eu` |
| pie | Sin proyecto · Reglamento: sin proyecto | Sense projecte · Reglament: sense projecte | Sen proxecto · Regulamento: sen proxecto | Proiekturik gabe · Arautegia: proiekturik gabe |
| botones | Ir a Composición → / Añadir | A Composició → / Afegeix | Á Composición → / Engadir | Konposiziora → / Gehitu |

## 8. Cobertura medida (y su salvedad)

Comparando los textos visibles de cada pantalla en `es` contra `ca`:

| pantalla | textos visibles | idénticos en ca |
|---|---:|---:|
| Coreografía | 9 | 0 |
| Validación | 7 | 0 |
| Admin* | 9 | 0 |
| Análisis | 12 | 1 |
| Proyecto | 15 | 1 |
| Composición | 14 | 1 |
| Resultado | 10 | 2 |
| Biblioteca | 25 | 6 |
| Música | 44 | 7 |
| **Reglamento** | **2645** | **2322** |

`*` Admin se mide sobre la plantilla estática: el panel se pinta al entrar.

**La salvedad importa:** los 2322 idénticos de Reglamento **no son etiquetas
sin traducir, son datos**. Muestra al azar: `Parejas Artísticas`, `Solo
Dance 2027`, `Quartets 2027`, `Free 2027` (nombres de programa),
`World Skate — Artistic Technical Rules 2027 · consulta 2026-10-02` (título
de documento externo) y avisos normativos guardados en los ficheros de
reglamento. Todo eso está en la lista de **«no traducir»** del encargo.
Lo que sí es interfaz de esa pantalla está traducido: `🔄 Actualitza les
dades`, `Consulta per a qualsevol usuari…`, `158 confirmats`, `32 pendents`,
`veure el detall ▾`.

## 9. Deuda que queda, y por qué no se ha masificado

Quedan **592 cadenas** sin clave (tabla del §3). No se han traducido de golpe
por tres razones, en este orden:

1. **§23 del encargo:** prohíbe reescrituras completas y refactorizaciones.
   Meter ~600 claves nuevas de una vez es justo eso, y en ficheros que se
   tocan a diario.
2. **Motores cerrados.** La mayor parte (≈330 cadenas) está en `js/motores/*`:
   `validacion.js`, `regulacion.js`, `reloj.js`, `taxonomia.js`, `montaje.js`,
   `cortes.js`… Son fases ya cerradas y con sus tests; meter `T()` dentro
   cambia el contrato de texto de esos módulos.
3. **«Añadir claves solo cuando sean necesarias».** Muchas de esas cadenas son
   mensajes de estado que devuelven los motores y que la interfaz pinta tal
   cual: traducirlas exige decidir si devuelven código o texto traducido
   (decisión de producto, §21 del encargo: *documentar y continuar*).

**Cómo se sigue este punto sin romper nada:** por bloques, empezando por
`js/motores/roles.js` (79, es la pantalla de Admin, la que menos usuarios ve
pero la más aislada) y `js/app.js` (158, es la que más se ve), con la
herramienta de arriba para medir antes y después y con la misma prueba de
§7 para verificar.
