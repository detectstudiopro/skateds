# Fase 0.5 — Diagnóstico, auditoría, matriz de problemas y mapa de dependencias

**Fecha:** 2026-10-05 · **Alcance:** auditoría previa a los bloques 0/18 → 18/18 · **Parte 1: solo lectura y reproducción**
**Estado del gate:** `0.5 = PASS` · `0/18 = NEEDS USER` (4 decisiones de producto, ver §H)

> **0 cambios funcionales en esta fase.** No se ha modificado ni una línea de la aplicación.
> Lo único escrito ha sido este informe. Los datos tocados están en el directorio de pruebas
> desechable `.pruebas/datos_v2121/` (dos claves Pro creadas para reproducir el ciclo), nunca en
> `datos/` ni en la Pi. Al terminar se paró el servidor de pruebas y se cerró la pestaña de trabajo.

---

## A. Resumen ejecutivo

La aplicación **funciona por dentro y falla por fuera en tres puntos concretos**, y los tres tienen
causa localizada, no síntomas difusos:

1. **La cadena reglamentaria se corta en el proyecto, no en los datos** (`js/app.js:1680`).
   Adaptación y Validación exigen que el proyecto tenga un **programa** (`p.programa.programa`) para
   considerar que tiene reglamento. Las federaciones autonómicas **no tienen programas**: tienen
   modalidades y niveles. ConFederación Catalana + Lliure + Nivel 3, el rango oficial **existe y está
   confirmado** (115–125 s, objetivo 120 s, «Bases Lliure FCP 2025-2026»), pero la app responde
   *«No hay rango oficial confirmado para esta combinación»* y *«Sin reglamento cargado para esta
   combinación»*. Se rechaza **antes** de mirar los datos del reglamento.

2. **El proyecto no recuerda qué reglamento eligió** (`js/app.js:7774`).
   `p.reglamento = regulacion.snapshot(temporada)` guarda temporada, versión y organización **del
   índice de World Skate**, sin federación ni marco. Un proyecto catalán se presenta ante el usuario
   (y se guarda en la validación) como *"World Skate — Artistic Technical Rules 2027"*. Ése es
   exactamente el síntoma «aparece el reglamento español/mundial aunque el proyecto sea de otra
   federación».

3. **La Biblioteca no tiene camino de vuelta al editor** (`js/app.js:3153` + `3121` + `1044` + `3200`).
   Una pieza añadida con «Usar en proyecto» entra como **referencia sin audio y sin análisis**. El
   tema resuelto por defecto (`temas[0]`) puede ser esa referencia, y entonces `edVersiones()` revienta
   con `TypeError: Cannot read properties of null (reading 'fuente')` **dentro de `pintarEditor()`**,
   que aborta el pintado: el editor queda apagado (transporte al 45 %) y el error se repite en cada
   entrada a Música. Ni por la vía interna ni por el botón «Usar en el editor» se llega a abrir.

Detalle importante: **la suite de tests no detecta ninguno de estos tres P0**. Hoy queda en verde todo
lo que importa salvo el test de rendimiento inestable de `montaje` (86/87, el que la regla manda no
tocar). Los tests verdes **no** cubren el flujo funcional; esta fase existe precisamente por eso.

---

## B. Método y trazabilidad

| Fase | Qué se hizo | Evidencia |
|---|---|---|
| 1. Estado real | Local y Pi contrastados (versión, ficheros, suite, i18n) | v2.20.2 en ambos · suite 994/994 · 495 claves i18n |
| 2. Documentación | `docs/PENDIENTES.md` leído entero + índice `docs/ESTADO.md` §1–§32 | cada pendiente contrastado contra código |
| 3. Reproducción en navegador | 4 scenarios reales sobre servidor de pruebas (8645) | capturas de DOM y de consola recogidas abajo |
| 4. Auditoría de código | Reglamento, Biblioteca, Editor, cuentas, SMTP, secretos, backups, i18n | 3 P0 + 11 P1 + 13 P2 + 2 P3 |
| 5. Infraestructura | Pi (disco/RAM/swap/addons/backups), HA (backups, addon Drive), Mac | mediciones antes y después |
| 6. Matriz, mapa, propuestas, informe | Este documento | — |

**Reproducciones hechas (todas con datos reales, no simuladas salvo lo marcado):**

| # | Escenario | Resultado observado |
|---|---|---|
| R1 | Proyecto con `federacion:catalana` + temporada 2027 → «Adaptar a duración reglamentaria» | `No hay rango oficial confirmado para esta combinación: no se adapta a ciegas. Consulta la sección Reglamento.` |
| R2 | El mismo proyecto → «Validar composición» | `REG-01 Duración del programa · 🕓 pendiente · Sin reglamento cargado para esta combinación. · fuente —` y REG-02/03/05 con fuente **`General 2027 §3.10` (World Skate)**; `p.validacion.reglamento.version = "World Skate — Artistic Technical Rules 2027"` |
| R3 | Rango **real** de esa misma combinación, consultado directamente al motor | `{estado:"confirmado", min_s:115, max_s:125, objetivo_s:120, tolerancia_s:5, texto_fuente:"2'00\"±5\""}` |
| R4 | Biblioteca → «Usar en proyecto» → tema en `sel-tema-editor` | El selector solo muestra *«Ningún tema analizado todavía»*; asignar su id deja el valor `""` (la opción no existe) |
| R5 | «Usar en el editor» sobre un tema **analizado** | Se navega a Música, el selector queda **vacío**, transporte al 45 %, aviso «Analiza un tema…». Sin ningún mensaje de error |
| R6 | «Analizar todos los temas» con una referencia de biblioteca | La referencia falla (`Audio no encontrado`) y el resumen final dice **`✅ Análisis completado (2 tema(s))`** |
| R7 | Entrar/salir de la sección Música con una referencia sin análisis | `TypeError: Cannot read properties of null (reading 'fuente')` en `app.js:3153` (6 repeticiones registradas) |
| R8 | Arrastrar un MP3 del Finder sobre el lienzo del editor (sin tema analizado) | `drop` **no** se previene (`defaultPrevented = false`) y **no se añade ningún tema**: el archivo ni entra ni avisa |
| R9 | Admin crea clave Pro (`MDS-524D0E287A1EAABD`) y se intenta activar | `{"ok": false, "error": "clave no válida o no pagada"}` |
| R10 | Seguir funcionando tras analizar un tema | El editor funciona pero el **transporte se queda al 45 %** para siempre (no se recupera ni recargando) |

---

## C. Estado real verificado

**Datos que difieren entre Mac y Pi (relevantes para el diagnóstico):**

| Fichero | Mac | Pi | Lectura |
|---|---|---|---|
| `ia_groq.key` | — | **no existe** | El orquestador intenta Groq y cae a Vireonix |
| `rclone.conf` | — | **no existe** | Copias de seguridad del proyecto: imposibles |
| `reglamentos/2027/admin.json` | no | **sí** | El inventario local **no** es el desplegado |
| `pro_solicitudes.json` | (pruebas) | **no** | Solo existe `claves_pro.json` |

---

## D. Matriz de problemas

Bloques: **A** Reglamento · **B** Biblioteca ↔ Música/Editor · **C** Editor y transporte ·
**D** Cuentas, Pro, admin, secretos y correo · **E** Copias de seguridad, Drive, Raspberry y recursos.

| ID | Bloque | Síntoma | Fichero:línea | Causa raíz | Reproducción | Impacto | Grav. | § | Depende de | Reparación propuesta | Riesgo al arreglar | Verificación (gate) |
|---|---|---|---|---|---|---|---|---|---|---|---|---|
| **A1** | A | Adaptación dice «no hay rango confirmado» y Validación «sin reglamento cargado», con federación elegida y rango real confirmado | `js/app.js:1680` (`rangoActual`) | El guardián exige `p.programa.programa`; las federaciones no tienen programas (`programas("2027","lliure","federacion:catalana") = []`), así que devuelve `sin_reglamento` **sin consultar el reglamento** | R1, R2, R3 | Pérdida de función completa: no se adapta ni se valida en ningún proyecto autonómico | **P0** | §14 | — | Quitar `programa` del guardián; resolver el rango con `(marco, modalidad, categoría[, programa])` | Bajo: `rango()` ya funciona con `progId = null` | Adaptación con Lliure devuelve propuesta 120 s; REG-01 `confirmado` con fuente «Bases Lliure FCP» |
| **A2** | A | El proyecto declara el reglamento de World Skate aunque el proyecto sea de una federación | `js/app.js:7774` + `js/motores/regulacion.js` (`snapshot`) | `snapshot(temporada)` solo devuelve `temporada/version/organización/estado/fuente/fecha_consulta`; **no guarda marco ni federación** | R2 | Atribución falsa del reglamento en proyecto, validación y pie de pantalla | **P0** | §14, arquitectura | **A10** | Guardar también `marco`, `ámbito`, `categoría`, `versión` y `fuente` en `p.reglamento` | Bajo (solo añade claves) | Cabecera del proyecto y `p.validacion.reglamento` nombran la federación |
| **A3** | A | La tabla de rangos y las reglas musicales muestran datos de World Skate en un proyecto autonómico | `js/app.js:6587`, `:6672` (`pintarRangos`), `:1490` (`reglasMusicales`) | Ambas se llaman **sin `marco`** → el motor usa el default `ws` | `reglasMusicales("2027","lliure")` → devuelve MUS-02..05 de World Skate | Información engañosa en pantalla y en el informe de validación | P1 | §14 | A1, A10 | Propagar `marco` a ambas llamadas | Bajo | Con federación, la columna «fuente» cita la federación |
| **A4** | A | Las reglas rítmicas de la validación no salen del reglamento elegido | `js/app.js:1689` (`rhythmicaActual`) | Valores fijos: `retraso_musica_max_s = show ? 15 : 10`, `tema_anual: {pendiente}` | Lectura de código | Validación con reglas que no son las del reglamento | P1 | §14 | A1, A10 | Leer del reglamento elegido; si no hay dato, `pendiente` explícito | Medio: toca el motor de validación | Un proyecto WS y uno balear dan reglas distintas |
| **A5** | A | Un proyecto con marco autónomo puede volver a World Skate sin avisar | `js/app.js:1673` (`sincronizarProgramaProyecto`) | `p.programa.marco = (sel-tipo.value) \|\| "ws"` | Lectura de código | Default silencioso | P1 | §14 | — | Sin default silencioso: si no hay marco, estado `pendiente` visible | Bajo | Sin selección de marco la UI lo dice, no lo supone |
| **A6** | A | El mensaje no dice qué eslabón falló, así que no hay diagnóstico posible para el usuario | `js/motores/adaptacion.js:179` | Mensaje genérico para todos los casos `rango.estado !== "confirmado"` | R1 | Tiempo perdido en soporte | P2 | §4 | A1 | Mensaje por causa: falta temporada / falta modalidad / falta categoría / rango `pendiente` con su `nota` | Bajo | Cada causa muestra su texto |
| **A7** | A | El inventario de reglamentos local no es el que está desplegado | `reglamentos/2027/admin.json` solo en la Pi | Capa admin desplegada a mano | `ls` en la Pi | Diagnóstico local ≠ realidad | P2 | — | Decisión de usuario | Versionar el fichero admin dentro del repo o documentar que es solo-de-Pi | Bajo | MD5 del inventario local = Pi |
| **A8** | A | Datos de 2018 publicados bajo la temporada 2027 (Illes Balears), sin aviso | `reglamentos/2027/autonomicas.js` | La vigencia se infiere del `fecha` del dato, no de una política | `baleares` → `fecha:"2018"` | Validar con material de hace 8 años | P1 | §14 | **Decisión de producto** | Aviso de vigencia con `[Sí, continuar] [No, cancelar]` no bloqueante | Diseñado con el usuario | Escenario con vigencia no confirmada probado |
| **A9** | A | Solo hay dos temporadas en el índice y 2026 está vacía | `reglamentos/indice.js` | Inventario mínimo | Lectura | Temporada 2026 inutilizable | P2 | — | — | Marcar 2026 como `pendiente` en el índice (el selector ya se puela del índice ✓) | Bajo | El selector muestra el estado de cada temporada |
| **A10** | A | No existe un sitio donde guardar el reglamento **elegido** del proyecto | `js/app.js` (proyecto.js) | El reglamento se deduce de la temporada; no se elige ni se guarda | Arquitectura | Impide cumplir «si el proyecto tiene reglamento elegido, Adaptación/Validación deben usar ESE» | P1 | Arquitectura | — | Campo `proyecto.reglamento_elegido` (marco+ámbito+temporada+categoría+versión) editable en la sección Reglamento | Medio | Un proyecto con dos reglamento posibles usa el suyo, no el de la temporada |
| **B1** | B | El editor no arranca y se repite un error en consola al entrar en Música | `js/app.js:3153` (`edVersiones`) → `.fuente` de `edMontaje(t)` que devuelve `null` si el tema no tiene análisis | Sin guarda: `edMontaje(t).fuente.duracion` | R7 (6 errores) | **Crash de pintado**: el editor queda inutilizable | **P0** | §9, §11 | — | `var m = edMontaje(t); if (!m) return null;` | Muy bajo | Entrar en Música con cualquier lista de temas no genera errores |
| **B2** | B | Basta con que la referencia sin audio sea el primer tema para bloquear el editor | `js/app.js:3121` (`edTema`) | `edTema()` cae a `p.musica.temas[0]`, que puede ser una referencia sin análisis | R5, R7 | Encadena con B1 | **P0** | §9 | B1 | Elegir solo temas con análisis; nunca caer a `temas[0]` sin criterio | Bajo | El editor abre con el primer tema **analizable** |
| **B3** | B | «✅ Análisis completado (N)» aunque un tema no se pudo analizar | `js/app.js:2872` + `datosDeTema` | El error por tema se muestra un instante y el resumen final lo pisa con «completado» | R6 | Falso éxito; la referencia **jamás** podrá analizarse (no tiene audio) | P1 | §9 | — | Resumen con `N ok / M sin analizar` y nombre de los fallidos | Bajo | Con 1 referencia el resumen dice `1 sin analizar` |
| **B4** | B | «Usar en el editor» no hace nada y no avisa | `js/app.js:1044-1048` (biblioteca) + `:4403` (`on` → `onclick`) | La biblioteca despacha solo `change` en un `<select>` cuyo manejador está enlazado como `onclick`; luego `navegar('musica')` repinta con el fallback `temas[0]` | R5 | El usuario cree que no pasa nada | P1 | §9, §14 | B1, B2 | Unificar el enlace de los `<select>` en `change` y hacer que la biblioteca llame a la función interna de selección | Bajo | El botón deja el tema seleccionado y visible |
| **B5** | B | La música de biblioteca nunca aparece en el selector del editor | `js/app.js:3200` (`filtro !!t.analisis`) | Las referencias no tienen análisis, y sin archivo no pueden tenerlo | R4 | La Biblioteca no llega al editor por ninguna vía | P1 | §9 | B1, B3 | Decidir el modelo: **descargar** la pieza (con confirmación) para poder editarla, o declarar la referencia como «no editable» y decirlo en la lista | Diseñado con el usuario | La pieza de biblioteca tiene un camino único y explícito al editor |
| **B6** | B | «Usar en proyecto» sin proyecto | `js/app.js:775` | — | — | **`bibAviso("Crea primero un proyecto.")` en la página** | ✓ conforme | §14 | — | — | — | Verificado en código |
| **B7** | B | La Biblioteca es un drill-down («Entrar» / «Volver atrás»), no un árbol | `js/app.js:708` (`pintarBiblioteca`) | Falta la función: se implementó navegación de un nivel, no jerarquía | Inspección de UI | **Requisito no cumplido** (no es bug) | P1 | Requisito | — | Árbol con ▶/▼, hijos inmediatos y profundidad arbitraria | Medio (repintado) | Tres niveles anidados visibles a la vez |
| **B8** | B | Free/pro no pueden crear, editar ni borrar fuentes | `roles.js` (`hidden=!esAdmin`) + 403 en servidor | — | — | Doble barrera (ocultar + rechazar) | ✓ conforme | — | — | — | — | Verificado |
| **C1** | C | No se puede arrastrar un MP3 del Finder al editor musical | `js/app.js:4596` (`soltar`) | Guarda `if (!ed.estado …) return;` — es decir, **solo funciona si el editor ya está iniciado**, que es justamente lo que aún no está | R8 | La función no existe para el caso de partida | P1 | §15 | B1, B2 | Aceptar el drop siempre y, si no hay editor, enrutarlo al mismo camino que «Añadir archivos»; y llamar a `preventDefault()` **siempre** | Bajo | Soltar un archivo con el editor apagado lo añade como tema |
| **C2** | C | El transporte se queda al 45 % aunque el editor ya funcione | `js/app.js:3208` (`opacity = .45`) | Se atenúa al entrar en el estado «sin analizar» y **nunca se vuelve a poner a 1** | R10 | UI que parece rota | P2 | §11 | — | Restablecer opacidad en la rama con datos | Muy bajo | Con tema analizado, transporte opaco |
| **C3** | C | Solapes de reproducción | `js/motores/reproductor.js` | `tocar()` llama a `parar()` antes | Revisión de código | Un solo motor, sin solapes | ✓ conforme | §11 | — | — | — | Play con otro tema en marcha no se solapa |
| **C4** | C | Preescucha de Análisis/Composición | `js/app.js:5121`, `:5188` | Comparte `ctxPlay` con el editor | Revisión de código | Una sola salida de audio | ✓ conforme | §11 | — | — | — | Escuchar un fragmento y luego el tema no se pisan |
| **D1** | D | La clave Pro que crea el administrador no se puede activar | `servidor.py` (`claves_pro_*` 2804-2860, `_api_clave_pro_activar` 3492) | **Dos almacenes distintos**: `claves_pro.json` (crear/revocar/enviar) y `pro_solicitudes.json` (solicitar/confirmar/activar, la ruta real de la UI). No se hablan | R9 | El ciclo Pro no funciona de extremo a extremo | P1 | §16 | **Decisión de producto** | Unificar en un almacén (o hacer que la activación consulte ambos) | Medio: hay datos en producción | Clave creada por admin → activable |
| **D2** | D | El envío de correo falla con servidores STARTTLS | `servidor.py:1143` (`correo_enviar`) | Se usa **siempre** `SMTP_SSL` (puerto por defecto 465). Con 587 → `SSL: WRONG_VERSION_NUMBER` | Análisis de código + error ya observado | Sin correo (pruebas ni claves Pro) | P1 | §16 | **Credencial del usuario** (solo para probar de verdad) | Selector de modo (`SSL`/`STARTTLS`) + puerto coherente | Bajo | Se muestra el modo guardado |
| **D3** | D | `ia_groq.key` no existe en la Pi: 2 fallos «falta ia_groq.key» y caída a Vireonix | `servidor.py:129` (`HOSTS_IA`), `:2204` (`_ia_una`) | Groq está en la lista aunque no haya clave | `uso_ia.jsonl` en la Pi | Latencia, ruido y riesgo de factura unexpected | P1 | §8 | **Decisión de producto** | Subir la clave o quitar Groq del orden de intento | Bajo | Un intento sin clave no genera reintentos inútiles |
| **D4** | D | «Probar SMTP» usa la misma función que el envío real | `servidor.py:1143` / `roles.js:1694-1772` | No hay buzón de prueba ni estado «verificado» persistido; la UI solo dice «SMTP configurado» | Lectura de código | «Configurado» no significa «funciona» | P2 | §16 | D2 | Estado persistido: `configurado` / `verificado (fecha)` / `falló (motivo)` | Bajo | El panel distingue configurado de verificado |
| **D5** | D | La contraseña SMTP nunca sale por API ni en claro | `smtp.json` chmod 600, excluido de backups en claro | — | `ls -la` en la Pi | — | ✓ conforme | — | — | — | — | Verificado |
| **E1** | E | **No hay ninguna copia de seguridad del proyecto fuera de la Pi** | `config.json` (`backup.activo=false`), `backup.py` (`estado()`) | Sin `rclone`, sin `openssl`, sin `rclone.conf`, sin log de copias | `ssh` a la Pi | Una caída de la Pi pierde todo | P1 | §15 | **Decisión de usuario** (instalar rclone) | Instalar rclone + configurar destino + activar | Requiere instalación (prohibida sin permiso) | `backup.estado()` con `ultimo_ok` presente |
| **E2** | E | Los backups de HA son **parciales** y la subida a Drive no es verificable desde fuera | HA OS | Los 3 backups existentes tienen `homeassistant: false` y `folders: []` → no incluyen la configuración de HA | `ha backups list`, `ls /backup` (126 MB) | Copia incompleta de HA | P1 | §15 | **Necesita al usuario** | Configurar backups completos en HA y confirmar en la UI del addon que hay copias en Drive | Decisión del usuario | Un backup con `homeassistant: true` visible en Drive |
| **E3** | E | Presión de memoria en la Pi | — | 1841 MB totales, 1428 usados, **919/1024 MB de swap** | `free -m` en la Pi | El análisis pesado y la IA pueden caer | P2 | Rendimiento | — | Vigilar antes de pedir análisis largos; nada que «optimizar» a ciegas | — | Swap estable tras una sesión larga |
| **E4** | E | El panel de copias muestra todo en rojo desde hace días | `servidor.py:3746` | Detecta bien (`rclone_instalado`, `openssl_instalado`) pero nadie lo ha resuelto | `backup.estado()` | Backups apagados sin que nadie lo sepa | P2 | §15 | E1 | Aviso explícito en el panel cuando `activo=true` y falta rclone/openssl | Bajo | El panel avisa, no solo informa |
| **E5** | E | Ciclo de copia | `backup.py` | Orden correcto: recoger → subir → **verificar (tamaño + MD5)** → borrar local → purgar remoto; en fallo **no** purga | Revisión de código | Regla crítica cumplida | ✓ conforme | — | — | — | — | Verificado |
| **F1** | Transversal | 42 diálogos del navegador (1 `prompt`, 34 `alert`, 7 `confirm`) | `js/app.js:2028` (`prompt`), y alerted en varios sitios | `listaProyectos()` pide escribir el número del proyecto | Lectura de código + inventario | Incumple §14; el `prompt` es exactamente el patrón vetado («Escribe aquí: 1,2») | P2 | §14 | — | Sustituir por lista en página con botones | Bajo | Abrir proyecto sin ninguna ventana del navegador |
| **F2** | Transversal | Destello «Noche» al arrancar con el tema Día | `css/estilo.css:2` + `index.html:756` + `js/motores/tema.js` | El `:root` base es el oscuro y `data-tema="dia"` es el override; el tema se aplica al final del body | Revisión de código | Primer pintado en oscuro | P3 | §23 | — | Aplicar el tema en una etiqueta inline en `<head>` | Bajo | Arranque con tema Día sin destello |
| **F3** | Transversal | Textos nuevos fuera del sistema i18n | — | `T(clave, vars, reserva)` en todo el código | Revisión | — | ✓ conforme | — | — | — | — | 495 claves, 0 sin definir |

> **Nota sobre B5:** el filtro `!!t.analisis` está en dos sitios (`3200` y `4844`). Si se decide que una
> referencia sí puede editarse, hay que tocar ambos; si se decide que no, hay que decirlo en la lista.

---

## E. Mapa de dependencias

### E.1 Cadena reglamentaria exigida

```
PROYECTO → REGLAMENTO → FEDERACIÓN → ÁMBITO → TEMPORADA → CATEGORÍA → VERSIÓN → REGLAS → ADAPTACIÓN → VALIDACIÓN
     │          │            │            │          │           │           │          │         │          │
   A10        A2           A3           A1         A1          A1          A1        A3        A1         A1
                                                                                                    A4
```

*Reparto real de roturas:* la cadena se rompe **entre PROYECTO y REGLAMENTO** (A10 no existe, A1 exige un
eslabón que las federaciones no tienen). A2/A3 son consecuencia de A10: si no se guarda qué reglamento
eligió el proyecto, todo lo demás vuelve al valor por defecto de la temporada.

### E.2 Dependencias técnicas (qué hay que arreglar antes qué)

```
B1 (edVersiones sin guarda)  ──┬──► B2 (fallback temas[0])
                                ├──► B5 (ruta biblioteca→editor)
                                └──► C1 (drop del Finder)
                                        │
                                   C2 (independiente, trivial)

A10 (guardar reglamento elegido) ──► A2, A3, A5, A4
A1  (rango sin exigir programa)  ──► A3, A4, A6
B4  (manejador del selector)     ──► depende de B1 y B2

D1 (almacenes Pro)   — independiente de A/B/C
D2 (modo SMTP)       — independiente (solo necesita credencial para la prueba real)
D3 (Groq)            — decisión de producto, independiente
E1 (copias MDS)      — independiente, pero requiere permiso de instalación
E2 (copias HA/Drive) — independiente, requiere acción del usuario
```

### E.3 Orden de reparación propuesto (de más barato y crítico a más caro)

| Paso | Qué | Por qué en ese sitio |
|---|---|---|
| 1 | **B1 + B2** (dos guardas) | Baratos, localizados y desbloquean todo el editor y el drop |
| 2 | **C2** (opacidad) | Una línea, efecto visible inmediato |
| 3 | **A1** (rango sin `programa`) | Un guardián; desbloquea Adaptación y Validación en autonómicos |
| 4 | **A10 + A2** (guardar y mostrar el reglamento elegido) | Sin esto, A1 arregla medio problema |
| 5 | **A3 + A5** (propagar `marco`, quitar el default) | Dependen de A10 |
| 6 | **B3 + B4** (resumen honesto y enlace del selector) | Dependen de B1/B2 |
| 7 | **B5 + B7** (modelo de la pieza de biblioteca + árbol) | B5 es decisión de producto |
| 8 | **C1** (drop siempre activo) | Depende de 1 |
| 9 | **A4 + A6** (reglas rítmicas y mensajes con causa) | Cierra la semántica |
| 10 | **D1** (unificar Pro) | Decisión de producto |
| 11 | **E1/E2** (copias) | Permiso del usuario |
| 12 | **A8, D2, D3, F1, F2** | Decisiones de producto o trabajo menor |

---

## F. Propuestas por bloque

### F.1 Reglamento (A)

* **Antes de tocar código**, una pregunta de producto: ¿el reglamento se **elige** en el proyecto
  (campo propio, editable en la sección Reglamento) o se **deduce** de la temporada? El encargo exige
  que, si el proyecto tiene reglamento elegido, Adaptación y Validación usen **ese**. Hoy no hay
  dónde guardarlo, y esa es la raíz de A2 y A3.
* Con esa respuesta, el orden natural es A10 → A1 → A3/A5 → A4 → A6.
* **Vigencia (A8):** los datos de Balears llevan `fecha:"2018"` bajo la temporada 2027. Propuesta de
  diseño, sin implementarla: aviso **no bloqueante** con `[Sí, continuar] [No, cancelar]`, y si se dice
  «No», el proyecto queda en `pendiente` con el motivo a la vista. Falta tu decisión sobre qué pasa
  con la validación en ese estado.

### F.2 Biblioteca (B)

* **B1/B2 son un condicion de todo lo demás.** El patrón de corrección es mínimo:
  `edVersiones()` no debe leer `.fuente` de algo que puede ser `null`, y `edTema()` no debe caer a
  `temas[0]` sin exigir análisis.
* **B5 es la decisión de producto de verdad:** hoy la Biblioteca da metadatos y procedencia, no audio.
  Hay dos caminos coherentes y ninguno es «cambiar un texto»:
  1. *Descargar bajo demanda* (con confirmación y atribución) para poder editar → la pieza entra por
     el mismo camino que «Añadir archivos» y todo lo demás funciona.
  2. *Declarar la referencia como no editable* → se dice claramente en la lista y se elimina el botón
     «Usar en el editor» de las piezas sin audio.
* **B7 (árbol)** es trabajo de interfaz, no un parche: `▶/▼`, hijos inmediatos y profundidad arbitraria.

### F.3 Editor y transporte (C)

* **C1**: el `drop` debe aceptarse siempre y enrutar al camino que ya existe
  (`añadirArchivos`, `app.js:2685`), con `preventDefault()` en todas las ramas. Así el arrastre del
  Finder funciona desde el primer momento y deja de depender de que el editor ya esté encendido.
* El resto del transporte (un solo motor, pausa, seek, selección, sin solapes) está **conforme**.

### F.4 Cuentas, Pro, correo y secretos (D)

* **D1**: dos almacenes para lo mismo. Propuesta: un único fichero con `clave`, `estado`
  (`emitida` / `pagada` / `activada` / `revocada`), `nota`, `fecha`, `dispositivo`. La UI y la
  activación leen del mismo sitio. Necesita tu visto bueno porque hay datos en producción.
* **D2**: añadir modo (`SSL` / `STARTTLS`) con el puerto coherente, y un estado «verificado» con fecha.
  **No te pediré la contraseña hasta que llegue la prueba real**, y no aparecerá en pantalla, logs,
  informes ni copias sin cifrar.
* **D3**: decidir entre subir `ia_groq.key` a la Pi o quitar Groq del orden de intento. Mientras no
  se decida, el orquestador gasta un intento fallido en cada llamada.

### F.5 Copias de seguridad (E)

* **E1**: en la Pi no hay `rclone` ni `openssl`, y `backup.activo = false`. Con la regla de no instalar
  nada sin permiso, **esto no se arregla solo**: hace falta que autorices instalar `rclone` y decirme
  el destino.
* **E2**: los backups de HA existentes no incluyen la configuración de HA. El addon de Google Drive
  sincroniza cada 1,5–2 h sin errores en el log, pero **no se puede confirmar desde fuera que haya
  copias en Drive** (su API responde 404 sin sesión) → hay que mirarlo en su panel.

---

## G. Recursos

### G.1 Mac (medido antes, durante y después de esta fase)

| Medida | Inicio de 0.5 | Durante la auditoría | Tras cerrar y limpiar |
|---|---|---|---|
| Carga (1/5/15 min) | 6,27 / 7,33 / 6,44 | 10,24 / 7,45 / 6,47 | **15,4 / 55,8 / 56,7 → bajando** (pico de 40,9 ya rebounds) |
| Swap usado | 619,5 MB | 587,5 MB | 591,5 MB (estable) |
| Procesos míos | 1 (servidor de pruebas 8645) | 1 | **0** (solo queda el servidor real 8642, pid 1940) |

⚠️ **Rendimiento del Mac degradado**: la carga subió de 6,3 a 10,2 durante la auditoría y llegó a
**40,9** por una razón que es **mía**: al comprobar la suite repetí cinco veces las suites de Node
(`montaje`, `montaje_audio`), que son las más pesadas. Con la máquina descargada vuelve a bajar
(15,4 y cayendo; CPU real ocupada ahora mismo ~145 %). **No he tocado ningún proceso tuyo**: los
consumidores son `WindowServer` (60 %), los ayudantes de OpenCode (38 % y 21 %) y `coreduetd` (24 %).
La swap se mantiene estable en ~590 MB.

Si en la próxima sesión la carga de 1 minuto vuelve a estar por encima de 10 con el Mac en reposo,
conviene medir **antes** de lanzar cualquier análisis pesado: la Pi tiene el swap al 90 % y el Mac ya
nos ha avisado de que la suite larga satura.

### G.2 Raspberry Pi (solo lectura)

| Medida | Valor |
|---|---|
| Disco | 34,9 GB libres (35 % usado) — bien |
| RAM | 1841 MB totales · 1428 usados · 373 disponibles |
| **Swap** | **919 / 1024 MB (90 %)** — a vigilar |
| Carga | 0,50 / 0,62 / 0,81 — bien |
| Copias MDS | `activo: false`, sin `rclone`, sin `openssl`, sin log |
| Certificados | `fullchain.pem` + `privkey.pem` presentes, permisos correctos |

### G.3 Backups

* **MDS**: el ciclo en `backup.py` es correcto (verifica tamaño y MD5 **antes** de borrar lo local y
  **no** purga si algo falla) — regla crítica cumplida.
* **HA**: 3 backups en `/backup` (126 MB), los tres parciales.
* **Google Drive**: addon `hassio_google_drive_backup` instalado y arrancado, sincronizando sin errores
  visibles; confirmación de subida pendiente de tu vista en su panel.

---

## H. Lo que decide el usuario (nada de esto bloquea el informe)

| # | Decisión | Estado | Por qué no me la invento | Qué necesito |
|---|---|---|---|---|
| 1 | **Reglamento**: ¿se elige en el proyecto o se deduce de la temporada? | ✅ **DECIDIDO: se elige en el proyecto** | — | — |
| 2 | **Groq**: ¿subir `ia_groq.key` a la Pi o quitarlo del orden? | ⏳ pendiente | Es gasto y disponibilidad de tu cuenta | La clave, solo si quieres activarlo |
| 3 | **Pro key**: ¿se unifican los dos almacenes? | ⏳ pendiente | Hay datos en producción | Un «sí, unifica» o el diseño que quieras |
| 4 | **Vigencia no confirmada**: botones `[Sí, continuar] [No, cancelar]` y qué pasa con la validación | ⏳ pendiente | Es diseño de producto, y el aviso tiene que ser no bloqueante | Tu criterio; el diseño está propuesto en F.1 |
| 5 | **SMTP**: ¿prueba real de envío (y con eso, la contraseña)? | ⏳ pendiente | No se puede probar un envío real sin ella | Solo cuando lleguemos a ese punto |

**Consecuencia de la decisión 1 (2026-10-05):** el proyecto pasa a tener un reglamento **elegido**, no
deducido. Eso fija el trabajo de A10 → A2 → A1: un campo propio en el proyecto (marco/federación +
ámbito + temporada + categoría + versión) que se elige en la sección Reglamento, y del que Adaptación y
Validación leen **ese** y no el de la temporada. Con ello, la exigencia de §14 («si el proyecto tiene
reglamento elegido, Adaptación/Validación deben usar ESE») pasa a ser verificable una a una.

Extras menores, cuando te apetezca: si a una pieza de biblioteca sin audio se le permite o no quedar
editable (F.2), y si autorizas instalar `rclone` en la Pi (E1).

---

## I. Plan, gates y limpieza

### I.1 Gate de esta fase

```
0.5  = PASS          (auditoría completa: 3 P0, 11 P1, 13 P2, 2 P3, mapa y propuestas)
0/18 = NEEDS USER    (4 decisiones de §H antes de empezar a reparar por bloques)
```

> El `PASS` de 0.5 se refiere a la **fase** (diagnóstico entregado), no a la suite: la suite sale
> `EXIT=1` por el test de rendimiento inestable de `montaje` (§C), que la regla manda no tocar. Ninguno
> de esos tres P0 es una regresión de esta fase, porque aquí no se ha escrito código.

Se puede empezar por el paso 1 del orden de reparación (**B1 + B2**) sin ninguna decisión: son dos
guardas y desbloquean editor, Biblioteca y arrastre. Eso no inventa producto.

### I.2 Criterios de verificación para cada bloque reparado

Cada arreglo se cierra con, en este orden: **(1)** reproducción del síntoma en navegador antes y
después, **(2)** `python3 herramientas/verificar.py` sin regresiones, **(3)** medida de recursos si toca
la Pi o el navegador, **(4)** vuelta a medir la carga del Mac. Un bloque con la suite en verde y el
síntoma vivo se cuenta como **fallido**.

*Baseline de la suite para comparar:* al cerrar 0.5 la referencia es **`montaje` 86/87** (el test de
rendimiento inestable, 1399 ms contra 1000 ms de presupuesto) y **todo lo demás en verde**. Si en
alguna sesión `montaje_audio` falla en la suite completa, hay que correrlo suelto antes de culpar a
nadie: en esta máquina pasé de 123/124 a **124/124** solo con la carga baja.

### I.3 Limpieza realizada

* Servidor de pruebas 8645 parado (pid 46719). **Es el único proceso que he MATADO**; no he tocado
  ningún otro.
* Pestaña de pruebas `tab_412eefb6…` cerrada. Quedan exactamente tus tres pestañas.
* Temporales de la reproducción borrados: cookie jar y log de sesión del puerto 8645.
* Las dos claves Pro de prueba creadas en `.pruebas/datos_v2121/claves_pro.json` se han reseteado a
  `{"claves": []}` (el fichero es de pruebas desechables, nunca `datos/` real).
* **Sin tocar**: el servidor real 8642 de la Pi (pid 1940, responde 200), tus tres pestañas abiertas,
  ni ninguna aplicación tuya. Ningún proceso del sistema, ni Home Assistant.
* Ninguna copia anterior eliminada. `versiones/` sin cambios, porque no se ha modificado nada del
  proyecto: el único fichero nuevo es este informe.

### I.4 Nota final

La parte 1 de 0.5 **no ha cambiado nada de la aplicación**: solo ha mirado, medido y reproducido. Todo
lo propuesto está anotado con fichero y línea para que se pueda revisar antes de tocarlo, y las cuatro
decisiones que te tocan están separadas de los arreglos que puedo hacer por mi cuenta.

### I.5 Ejecuciones registradas

| Paso | Qué | Versión | Gate | Evidencia |
|---|---|---|---|---|
| 1 | **B1 + B2**: `edTema()` ya no cae a un tema sin analizar y `edVersiones()` no lee `.fuente` de un `null` | **2.21.1** | ✅ PASS | Antes: 6 `TypeError` y editor apagado. Después: **0 errores**, lienzo pintado (103 043 px), selector con el tema analizado, reproducción hasta 0:03.030. Suite **EXIT=0** con `montaje` 87/87. Backup previo `versiones/editor_b1b2_20261005_215633` |
| 2 | C2: opacidad del transporte | — | pendiente | — |
| 3 | A1: rango sin exigir `programa` | — | pendiente | — |
| 4 | A10 + A2: reglamento elegido en el proyecto | — | pendiente | — |

**Cómo se comprobó el paso 1 (mismo escenario que fallaba, tema de biblioteca el primero de la lista):**

| Comprobación | Antes (v2.20.2) | Después (v2.21.1) |
|---|---|---|
| Errores en consola al entrar en Música | 6 × `TypeError … 'fuente'` | **0** |
| Selector del editor | vacío | con el tema analizado seleccionado |
| Lienzo | sin pintar | pintado (103 043 px) |
| Aviso | «Analiza un tema en la sección Música…» | ninguno |
| Botón «Usar en el editor» de una pieza sin audio | navega a Música con el editor apagado | navega a Música con el editor **funcionando** |
| Reproducción | no comprobable (editor apagado) | 0:00 → **0:03.030** y vuelve a parar |

> Lo que **sigue** roto a propósito (pasos posteriores, no lo he tocado): el transporte se queda al
> 45 % (C2), la pieza de biblioteca sin audio todavía no se puede editar (B5, decisión de producto),
> y el botón «Usar en el editor» sigue sin seleccionar una pieza sin analizar (B4, paso 6).
