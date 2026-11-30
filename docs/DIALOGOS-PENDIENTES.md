# Diálogos del navegador — recuento real y propuesta

Actualiza `docs/DIALOGOS-VENTANAS.md`, que estaba en **39** y se ha quedado
obsoleto. El recuento de hoy es **68**.

Recuento hecho con `herramientas/dialogos_clasificar.py`, que quita comentarios
y literales de cadena antes de contar (el mismo método que documenta el
documento original), y apunta función y texto de cada llamada. Los números de
línea están verificados contra el fichero.

    python3 herramientas/dialogos_clasificar.py

| fichero | `alert` | `confirm` | `prompt` | total |
|---|---:|---:|---:|---:|
| `js/app.js` | 49 | 11 | 2 | **62** |
| `js/motores/roles.js` | 0 | 5 | 0 | **5** |
| `js/motores/admin_datos.js` | 0 | 1 | 0 | **1** |
| **total** | **49** | **17** | **2** | **68** |

---

## 1. Agrupados por zona de la aplicación

| Zona | alert | confirm | prompt | Qué hace el usuario ahí |
|---|---:|---:|---:|---|
| **Multipista · sesiones** (`actualizarSesionesUI`) | 9 | 0 | 0 | Guardar, recuperar y borrar sesiones de ensayo |
| **Compartir proyecto** (`compartirProyecto`) | 5 | 1 | 0 | Generar y difundir el enlace de un proyecto |
| **Resultado · «planned»** (`abrirPlanned`, `exportarPlannedJSON`) | 5 | 0 | 0 | Abrir y exportar la hoja de planned |
| **Composición** (`pintarComposicion`, `aplicarPropuesta`, `reproducirComp`) | 5 | 1 | 0 | Montar y ajustar la composición |
| **Música · temas** (`añadirArchivos`, `quitarTemaProyecto`, `importarUno`) | 4 | 3 | 0 | Aportar, importar y quitar música |
| **Editor musical** (`reproducirRango`, `pintarFragmentosEnAnalisis`) | 3 | 0 | 0 | Escuchar rangos y fragmentos |
| **Fragmentos** (`añadirFragmentoDe`, `añadirFragmento`) | 3 | 0 | 0 | Añadir fragmentos a la composición |
| **Biblioteca** (`biblioQuitarMia`, `avisarSiFaltaMusica`) | 1 | 1 | 0 | Gestionar música propia |
| **Separación** (`separarAhora`) | 0 | 1 | 0 | Separar voz de lo instrumental |
| **Resto** (repartido en ~12 funciones más) | 14 | 10 | 2 | Varios |

---

## 2. Por consecuencia para el usuario

**`confirm` — 17 casos. Son los que importan.** El usuario puede destruir algo
sin querer: quitar un tema, quitar música propia, borrar una sesión, exportar
saturo. Hoy la ventana del navegador bloquea la pantalla, no se puede traducir
y desaparece sin dejar rastro.

**`alert` — 49 casos.** Casi todos son información de operación: «sesión
guardada», «no hay sesión activa», «no se pudo compartir». No destruyen nada,
pero **el mensaje se pierde al cerrar la ventana** y no se puede copiar ni
traducir.

**`prompt` — 2 casos.** Piden un número («Volumen del clip (0-2.0…)»). Son los
menos problemáticos, pero también bloquean.

---

## 3. Lo que se puede corregir sin decidir nada nuevo

Sólo tres zonas tienen ya un sitio donde poner el mensaje, así que convertirlas
**no inventa diseño**: usa lo que existe.

| Zona | Buzón que ya existe | Casos aprovechables |
|---|---|---|
| Editor musical | `#editor-avisos` | los 3 `alert` de `reproducirRango` y `pintarFragmentosEnAnalisis` |
| Biblioteca | `#biblioteca-avisos` | `avisarSiFaltaMusica` |
| Proyecto | `#restablecer-aviso` | los `alert` de precondición («necesita un proyecto») |

Son unos **5 casos** de 68. Poco, pero es el trozo que se puede hacer sin
preguntarte nada: el mensaje es el mismo, sólo deja de ser una ventana del
navegador.

**Los `confirm` no entran aquí.** No hay en la aplicación un cuadro de
confirmación reutilizable fuera de Administración (`confirmarAdmin()` y
`confirmar()` viven en los módulos de Admin, y Admin ya está convertido).
Poner uno nuevo **es** una decisión de diseño: dónde aparece, si bloquea la
pantalla, si tiene un botón «no volver a preguntar».

---

## 4. Lo que necesita una decisión tuya

No lo invento. Para cada grupo, la decisión concreta:

| Grupo | Casos | Decisión que hace falta |
|---|---:|---|
| `confirm` destructivos | 17 | ¿Cuadro único reutilizable, o uno por pantalla? ¿Se puede marcar «no volver a preguntar»? |
| `alert` de operación | 44 | ¿Dónde se leen? Un buzón general arriba (nueva infraestructura), la línea de estado de cada zona, o se quedan como están. |
| `prompt` de valor numérico | 2 | ¿Campo en pantalla junto al control, o se dejan? |

**Nota sobre el documento original**: sigue siendo válido su conclusión —«decidir
dónde se ve cada mensaje es una decisión de producto»— pero su recuento (39) y
su lista de líneas están obsoletos. Este documento lo reemplaza como punto de
partida; no lo borra.

---

## 5. Estado

- **Sin cambios de código.** Sólo recuento y clasificación.
- La herramienta `herramientas/dialogos_clasificar.py` es nueva y se puede
  volver a ejecutar cuando se haya avanzado, para no contar a mano.
