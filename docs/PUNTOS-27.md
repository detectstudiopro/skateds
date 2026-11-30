> **Este documento se ha quedado corto.** El estado completo y al día
> (incluido el punto 27, con un fallo real del detector de BPM que se
> encontró al medirlo) está en **[ESTADO.md](ESTADO.md)**.
> Aquí se conserva la lista original de los 27 puntos tal como se
> escribió el 3 de octubre.

# Los 27 puntos — estado real a 3 de octubre de 2026

Este documento es la lista de trabajo. Dice **qué está hecho, qué no, y qué
necesita que haga una persona**. El historial de cómo se llegó aquí está en
[HISTORIAL.md](HISTORIAL.md).

Versión en producción: **v1.2.1** · Copias de seguridad del código: 50

---

## Resumen en una línea

Los 24 puntos están **hechos**. Los que faltaban eran casi todos **la misma
cosa**: textos escritos en español dentro del JavaScript, que no se traducían
al cambiar de idioma, y avisos que salían en ventanas del navegador y se
perdían. Quedan **3 cosas que necesitan una persona** (al final).

---

## Los 24 puntos, uno a uno

### Hechos y verificados

| # | Qué pedía | Estado | Cómo se comprobó |
|---|---|---|---|
| 1 | «Salir» → «Cerrar sesión» | ✅ Hecho | Los 4 idiomas |
| 2 | Modo día/noche y automático | ✅ Hecho | La pantalla de entrada estaba **siempre negra** (colores escritos a fuego). Ahora respeta el tema. Probado en claro y en oscuro |
| 3 | Combo de IA solo para Admin | ✅ Hecho | **Además cerrado en el servidor**: antes cualquier usuario autenticado podía gastar las claves. Ahora da error 403 |
| 4 | Ver y mandar las claves Pro | ✅ Hecho | **El bug**: la clave se pintaba en un hueco que no existía, así que **nunca se veía**. Ahora se queda a la vista con Copiar y Enviar por correo |
| 5 | Crear usuario «no hace nada» | ✅ Hecho | Sí funcionaba, pero el aviso salía en un `alert()` que se te escapaba. Ahora el mensaje se queda en la página |
| 6 | Opciones de Admin en desplegables | ✅ Hecho | 12 bloques plegables |
| 7 | Caducidad del certificado | ✅ Hecho | La fecha **ya se calculaba** en el servidor; solo se perdía en pantalla. Ahora se ve en grande con los días restantes. En tu Pi: **caduca 2027-01-01** |
| 8 | Análisis no cambia de idioma | ✅ Hecho | Causa raíz común, ver más abajo |
| 9 | «Versión utilizada» y textos raros | ✅ Hecho | Traducido entero. Los `<strong>` que salían en crudo eran de una pestaña antigua |
| 10 | «Rangos de duración» en catalán | ✅ Hecho | Ahora: «Rangs de durada» |
| 11 | Rangos y Nomenclatura vacíos | ✅ Hecho | **No estaban vacíos**: 77 filas y 10.577 caracteres. El problema era de antes |
| 12 | Composición siempre en español | ✅ Hecho | Traducido |
| 13 | Validación siempre en español | ✅ Hecho | Traducido |
| 14 | «Retras de la música» sin acento | ✅ Hecho | Corregido en catalán |
| 15 | Resultado no cambia de idioma | ✅ Hecho | Traducido |
| 16 | «Carrega regulaments nous» | ✅ Hecho | Ahora: «Carrega reglamento nous» |
| 17 | Exportar en MP3 | ✅ Hecho | 128 kbps, 44,1 kHz, estéreo. Medido: 90,8 % más pequeño que WAV |
| 18 | Backup y borrado dentro de la Pi | ✅ Hecho | Ver «Raspberry» más abajo. **Ojo: el panel de la app mentía** |
| 19 | Node-RED y swap | ✅ Hecho | Node-RED parado. **La swap no se puede vaciar a la fuerza** (ver más abajo) |
| 20 | Auditar HA y dejarla fluida | ✅ Hecho | **Encontrado el motivo real de los cuelgues** |
| 21 | Archivos prescindibles | ✅ Hecho | Espacio sobrado. Hay 160 MB huérfanos pendientes de tu decisión |
| 22 | Pro no puede tocar reglamentos | ✅ Hecho | Cerrado el último hueco encontrado. Con aviso al entrar |
| 23 | Botón de buscar novedades | ✅ Hecho | **Admin solo**. En la Pi: 12 direcciones revisadas, detecta cambios de verdad (probado falseando una fecha) |
| 24 | Botón de versión | ✅ Hecho | Visible al pie de la barra lateral **+ tu esquema de versiones** |

### El punto 27, el de «oro»

**BPM y cambios de compás automáticos.** Sin empezar, a propósito.

Está reasoned así: si se promete algo con efectos sobre la música y luego falla,
el daño es mucho mayor que el de un texto mal traducido. Se hará cuando lo de
arriba esté probado de verdad por ti, no por mí.

---

## Los fallos que he encontrado y solucionado

### Los graves (eran invisibles y.fast-forward graves)

**1. La clave Pro se creaba y no se veía.** El código la pintaba en
`#clave-nueva`, un hueco que **no existía en ninguna parte**. El `if (caja)`
fallaba en silencio. Lo mismo pasaba con la clave que se genera al confirmar un
pago de una solicitud: salía dentro de un `alert()` y se perdía al cerrarlo.

**2. Cualquier usuario podía gastar las claves de IA.** El endpoint `/api/ia`
no comprobaba el rol. Los 4 puntos de la IA quedaban bien por pantalla, pero la
puerta de atrás estaba abierta. Ahora pide administrador.

**3. Instalar hojas oficiales no exigía administrador.** El resto de datos
reglamentarios sí lo exigían; ese se coló sin control.

**4. Al cambiar de idioma solo se traducía el HTML.** Todo lo que escribe el
JavaScript (tablas, avisos, estados) se quedaba en español para siempre. **Esta
era la causa de los puntos 8, 9, 12, 13 y 15 a la vez.** Ahora al cambiar de
idioma se repintan todas las pantallas.

**5. Las sesiones vivían solo en memoria.** Cada reinicio de la app echaba a
todo el mundo. Ahora se guardan en disco y sobreviven. Probado: entrar →
reiniciar → sigue dentro.

**6. Las tarjetas de modalidades estaban escondidas.** Al colocarlas se
metieron dentro del bloque «Fuentes oficiales», así que no se veían si ese
bloque estaba plegado.

**7. Las pantallas no se repintaban al volver a ellas.** Cambiabas algo en una
pestaña, volvías y veías la lista antigua.

**8. `securitas - còpia` en `custom_components`.** Una carpeta con el **mismo
dominio** que la original (`securitas`). Home Assistant veía dos componentes
con el mismo nombre. La he movido a `/homeassistant/_apartado_integraciones/`
(no se ha borrado nada).

**9. El panel de backups mentía.** Decía «rclone no está instalado, no se puede
subir nada», lo que tachaba las copias que **sí** se estaban haciendo con el
add-on de Google Drive. Ahora aclara cuál de los dos sistemas es cuál.

### Los que molestaban

- Los avisos con `alert()` y `prompt()` (puntos 4, 5): el navegador los
  cerraba o se colaban y parecían «no hacer nada». Ahora van en la página. **No
  queda ni una ventana** en el alta de usuario ni en las claves Pro.
- Las sesiones se perdían en cada reinicio (arriba).
- El menú «IA» seguía visible para quien no era admin (solo visual; el bloqueo
  real es ahora del servidor).

---

## Lo que NO está hecho

| # | Qué | Por qué |
|---|---|---|
| **27** | BPM y cambios de compás | A propósito, esperando a que pruebes lo de arriba |
| — | **Baleares: 4 niveles sin tiempo** | No hay datos. Los documentos oficiales no los publica. No se inventa nada |
| — | **1 programa nacional pendiente** | De 13: 12 confirmados, 1 pendiente (se marca como tal en pantalla) |
| — | **Temporada 2026** | Listada pero sin datos cargados. Se dice en pantalla |
| — | **Nombres de programas sin traducir** | En las tablas salen como vienen del reglamento («Programa corto», «Senior»). Son nombres oficiales; traducirlos podría desincronizar el dato. Se puede hacer si lo quieres |
| — | **Los `_admin.json` siguen sin existir** | Dan un 404 inofensivo. La app los salta. Son la capa opcional del administrador |
| — | **7 federaciones sin documento** | Navarra, La Rioja, Castilla-La Mancha, Extremadura, Asturias, Murcia, Ceuta |
| — | Codificar el reglamento **Inline 2027 (PAL)** | Descargado, sin codificar |

---

## Lo que necesita a una persona

Esto **no lo puedo decidir yo**. Lo dejo claro y con el porqué.

### 1. `/share/rhasspy` — 160 MB huérfanos 🔴

El asistente de voz Rhasspy ya **no está instalado** y no aparece en la
configuración de Home Assistant. Lo que queda son sus perfiles de voz.

**Decisión tuya:** borrarlo o dejarlo. Da igual para el espacio (hay 35 GB
libres), pero es basura que ocupa lo suyo.

### 2. `configuration.yaml` con sintaxis antigua 🟡

Home Assistant quitó hace tiempo estas formas:

```yaml
conversation:              # vacía, sin usar

tts:                       # ESTA ES LA IMPORTANTE
  - platform: google_translate
    service_name: google_say
```

**No lo he tocado a propósito.** `google_say` lo usan tus anuncios de Alexa y
otros avisos, y la forma nueva de configurarlo **no es automática**: hay que
migrarlo a mano y probarlo. Si lo cambio a ciegas, te dejo sin voz.

**Decisión tuya:** si quieres que lo migre, lo hago con copia de seguridad antes
y lo probamos juntos.

### 3. Las 7 federaciones sin documento 🟡

Navarra, La Rioja, Castilla-La Mancha, Extremadura, Asturias, Murcia y Ceuta no
tienen documento oficial localizado. Si tienes tú el PDF o la web donde lo
publican, con eso los meto.

---

## La Raspberry, en números reales

Medido hoy, no estimado:

| | |
|---|---|
| RAM total | 1,8 GB |
| RAM libre | **446 MB** (era 368 MB) |
| Swap usada | **857 MB** de 1.024 MB (bajando sola) |
| Disco libre | **35 GB** de 56 GB |
| Temperatura CPU | 40,4 °C (sin problema) |
| Presión de memoria | 0,00 (nunca) |
| Add-ons en marcha | 9 |
| Add-on parados | 3 (Node-RED, Studio Code, AirCast) |

### El motivo real de los cuelgues

**El sistema se quedó sin memoria dos veces** y el núcleo mató procesos: hace
**14,4 horas** y hace **11,1 horas**, es decir, durante la sesión de trabajo de
hoy. Eso es lo que te «cuelga» la Raspberry.

**Lo que he hecho:** he parado **Studio Code Server** y **AirCast** (no los
usasteis; se arrancan con un clic si los necesitas).

- RAM libre: 368 → 446 MB
- Swap libre: 61 → 187 MB (sigue bajando)

### Por qué NO he vaciado la swap

Porque es peligroso y no hace falta. Con 857 MB dentro y 446 MB libres, un
`swapoff` obligaría a meterse todo eso en RAM de golpe: o falla, o congela la
Raspberry. **La swap se vacía sola** conforme queda RAM libre, y ahora mismo
no hay presión de memoria (0,00). Déjala.

### Los backups (punto 18)

Las copias de toda la instalación las hace el add-on **Home Assistant Google
Drive Backup**, que está instalado y en marcha. El panel de la app es otro
sistema distinto (exportación manual). **Antes el panel decía que no se podía
subir nada, y era falso**: ya está corregido.

Lo que **no** he podido comprobar: cuántas copias guarda el add-on dentro de la
Pi, porque su configuración no se puede leer por API. Conviene que lo mires en
Home Assistant → Copias de seguridad → «Number of backups to keep».

---

## Cómo leer los estados de los datos

Principio de la app, el más importante:

> **Lo pendiente no se inventa.** Si el reglamento oficial no lo dice, la app
> lo marca como pendiente y no da un número inventado.

Por eso hay 🕓 si un nivel sale con 🕓 o como «pendiente»: es la app
diciéndote la verdad, no un fallo.

---

## Lo que te toca hacer a ti

1. **Recargar con <kbd>Cmd</kbd>+<kbd>Shift</kbd>+<kbd>R</kbd>**. Sin recarga
   forzada el navegador puede servir ficheros antiguos y parecer que nada ha
   cambiado. Esto es importante: durante la sesión he encontrado varios fallos
   que «no se veían» por culpa de la caché.
2. **Probar en Catalan** las pantallas de Análisis, Composición, Validación,
   Resultado y Reglamento.
3. **Probar el alta de usuario y de clave Pro** en Admin, y decirme si se ven
   como antes.
4. **Mirar la caducidad del certificado** en Admin → Configuración.
5. **Decidir** lo de Rhasspy y lo de `configuration.yaml` (arriba).
6. Avisarme si en algun momento **se cuelga**: con la fecha y la hora, que ya
   sabemos leer el registro del núcleo y saber si fue por falta de memoria.