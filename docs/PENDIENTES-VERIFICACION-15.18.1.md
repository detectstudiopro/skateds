# PENDIENTES DE VERIFICACIÓN — SkateDS v15.18.1 desplegada

**Estado actual (14-nov 21:52):** los 18 ficheros de v15.18.1 están **subidos y
verificados por SHA-256**, pero **el contenedor NO se ha reiniciado**: el proceso
en memoria arrancó el 14-nov 06:34 con `version=15.16.4` (pid 18, según
`datos/servidor.log`). El latido es fresco y la web publica «15.18.1» porque lee
`version.txt` del disco: **la versión publicada no es la versión en ejecución**.

> Nada de lo que depende del proceso Python está activo todavía. No provocar el
> reinicio desde OpenCode: es una acción exclusiva de OuiPanel.

---

## 1. ⏳ Reinicio del contenedor (ACCIÓN DEL USUARIO)

**Qué hacer:** OuiPanel → reiniciar el servicio de SkateDS (puerto 8206).
**Cómo sé que ocurrió:** `datos/servidor.log` tendrá una línea nueva
`arrancando: … version=15.18.1` con fecha/hora posteriores al despliegue.
**Yo compruebo tras cada reanudación** (SFTP de `servidor.log` y `latido.json`).

## 2. ⏳ Verificación post-reinicio (automática tras el reinicio)

| Comprobar | Cómo | Evidencia esperada |
|---|---|---|
| Versión real en ejecución | `servidor.log` + página servida | `version=15.18.1` en el log de arranque |
| Login y sesiones | `POST /api/login` con cuenta real + `GET /api/rol` | 200/401 JSON correctos; sesión emitida |
| Usuarios y permisos | SHA de `datos/usuarios.json`, `sesiones.json` contra la copia | idénticas |
| FreeLLMAPI completo | `GET /api/admin/flm/estado`, `claves`, `prueba/estado` (con sesión admin) | `ok: true`, clave 🟢/🟠/🔴, catálogo 466 modelos |
| Identidad conservada | SHA de `freellmapi.token`, `flm_admin.json`, `freeapi.db` | idénticas a la copia previa |
| Núcleo IA | `POST /api/ia` (cadena auto) | 200 con texto |
| Estáticos | `?v=15.18.1` servidos, `roles.js` 200 | sin 404 nuevos |
| Errores nuevos | cola de `datos/servidor.log` | sin trazas ni «ESTRUCTURA ROTA» |

## 3. ⏳ Gestión de IA en producción (requiere sesión admin)

- Panel «Gestión de IA»: estados REALES por proveedor (verde/amarillo/rojo con
  fecha y motivo), desplegables proveedor→modelo con filtro.
- **«PROBAR TODOS LOS MODELOS»**: pulsar y vigilar el avance (comprobados/total,
  correctos/fallidos) y el resultado por modelo.
- Prueba individual de un modelo y desactivado/reactivado.
- Asignación de modelo por función (se guarda en `ia.flm_modelos`).

## 4. ⏳ Importador con enlace real de Spotify

- Pegar un enlace de Spotify → identificar canción, ver candidatos/alternativas,
  elegir la correcta y ver la **vista previa oficial** (oEmbed).
- Comprobar que la descarga solo se ofrece donde hay vía autorizada.
- Registrar incidencias de red o de catálogo.

## 5. ⏳ Editor musical con audio real

- Cargar un audio, seleccionar un tramo, copiar, crear **pista en blanco**
  («Añadir pista en blanco») y pegar: comprobar onda dibujada y duración.
- Aplicar **varios fundidos** y comprobar que los anteriores se mantienen y se
  representan; deshacer/rehacer.
- Reproducir el conjunto y exportar.

## 6. ⏳ OIDC y pantalla de entrada

- Comprobar si hay **bloques duplicados** de Google/Apple/Microsoft.
- Comprobar que no queda ningún «Cargando…» permanente.
- (Referencia conocida: los 7 fallos de `oidc_microsoft_prueba.py` son
  preexistentes y dependen de `url_base` de producción; no deben aumentar.)
- Pendiente real: acceso con cuenta personal de Microsoft (requiere tu cuenta).

---

## Autorizaciones pendientes (NO implementar hasta que el usuario lo pida)

- Sistema de **avisos de novedades** al usuario (una vez por novedad, cuenta
  atrás 10 s, cierre con X, persistencia por usuario).
- Botón permanente **«Novedades»** con historial bajo «Versión: XX.XX.XX».
- **Conversión Free→Pro** sincronizando caducidad/días.
- **Gestión de días** (+/-) desde Administración.

**No desplegado, no modificado, no reiniciado por OpenCode.**

---

## Preparación técnica (plan listo, SIN implementar)

### Avisos de novedades + botón «Novedades»

**Dónde encaja sin romper nada:**
- **Datos:** un fichero por usuario en `datos/` (`novedades_vistas.json`, 0600,
  con `{id_novedad: fecha_vista}`) — nunca dentro de `usuarios.json` ni
  `sesiones.json`, para no tocar datos de cuenta. Entraría en `NUNCA_SERVIR`
  (ampliado ya en v15.18.1).
- **API:** `GET /api/novedades` (lista pública con `id`, texto por idioma ya
  traducido) y `POST /api/novedades/vista {id}` (marca la vista; con sesión).
  Ambas con sesión excepto la lista, que sirve para pintar sin fricción.
- **Contenido:** las novedades salen del **CHANGELOG ya existente**: una entrada
  por versión con su identificador estable (`v15.18.1`, `v15.19.0`…), sin
  duplicar documentación. Textos en lenguaje cotidiano y en los 4 idiomas
  (claves `novedades.*` en los `dic_*.js`).
- **Interfaz:** aviso único auto-descriptivo (10 s de cuenta atrás visible,
  cierre con X, no reaparece) + botón permanente **«Novedades»** junto a
  «Versión» en la barra de pestañas, que abre el historial completo.
- **Diseño:** reutiliza los componentes y variables CSS existentes
  (`.aviso`, `.ayuda`, botones `.mini`/`.primario`, `--pista-bg`…): cero
  colores ajenos a SkateDS.
- **Pruebas:** `herramientas/novedades-prueba.js` (una vez por novedad,
  persistencia tras cerrar sesión, cuenta atrás, cierre manual, historial).

### Conversión Free→Pro y gestión de días

- Reutilizar `free_estado_publico()` y el registro de cuentas por correo ya
  existente; la conversión fijaría `rol: pro` + `hasta` y **sincronizaría** la
  fecha que ve el usuario con la de Administración (hoy pueden divergir).
- Los días (+/-) serían un ajuste del `hasta` sin cambiar el rol, con
  `ia_admin_log` de la acción y confirmación en pantalla.
- Pruebas en `pruebas_gestion/` (conversión, caducidad, suma/resta, bloqueo).