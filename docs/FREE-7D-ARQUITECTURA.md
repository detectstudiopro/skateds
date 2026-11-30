# SkateDS — Prueba gratuita de 7 días: arquitectura y estado real

Fecha: 2026-10-31  
Versión local documentada: **10.2.1**  
Producción en el momento de este documento: **9.16.2**  
Estado: **implementado localmente**, **no desplegado**.

---

## 1. Qué existe actualmente

### Antes

- `GET /api/rol` daba días Free.
- Usuarios registrados usaban `creado_ts` del usuario local.
- Modo anónimo confiaba en `free_inicio` enviado por el navegador.
- Borrar datos del navegador podía reiniciar la prueba anónima.
- El banner mostraba días, pero sin fecha exacta ni aviso obligatorio.

### Ahora, en local

- Registro central en servidor: `free_prueba.json`.
- Solicitud por correo: `/api/free/solicitar`.
- Verificación por token: `/api/free/verificar`.
- Entrada Free: `/api/entrar_free` requiere `access_token` de un solo uso.
- Sesión Free vinculada al `usuario_id` del registro central.
- `/api/rol` usa el registro central para sesiones Free identificadas.
- Banner con días restantes y fecha exacta de caducidad.
- Aviso obligatorio en cada acceso mientras la prueba está activa.

### Contrato de acceso

1. El usuario envía su correo.
2. Si es una cuenta nueva o pendiente, se crea un token de verificación.
3. Si el correo está verificado:
   - desde un dispositivo ya asociado, se emite un token de acceso;
   - desde un dispositivo nuevo, se exige un nuevo token de verificación por correo.
4. `verificar` valida el correo y devuelve un `access_token`.
5. `entrar_free` consume el `access_token` y crea la sesión.

Importante: `usuario_id` no se devuelve ni se acepta como credencial.

### Tokens

Se guardan dos tipos:

- `verificaciones`: token enviado al correo; caduca en 24 h.
- `accesos`: token de un solo uso para crear sesión; caduca en 1 h.

Ambos son aleatorios y se eliminan al consumirse.

---

## 2. Registro central

Ruta:

```text
free_prueba.json
```

NUNCA se sirve por HTTP (`NUNCA_SERVIR`). Se guarda con permisos `0600`.

Estructura mínima:

```json
{
  "ip_sal": "...",
  "usuarios": {
    "free_<id>": {
      "id": "free_<id>",
      "email": "correo@ejemplo.com",
      "email_verificado": true,
      "creado_ts": 0,
      "inicio_ts": 0,
      "caduca_ts": 0,
      "dispositivos": {
        "disp_aleatorio": { "primera": 0, "ultima": 0, "veces": 0 }
      },
      "ips": {
        "hash_ip": { "primera": 0, "ultima": 0, "veces": 0 }
      },
      "eventos": [
        { "t": 0, "tipo": "verificada", "detalle": "correo verificado" }
      ]
    }
  },
  "verificaciones": {
    "token": { "usuario_id": "free_<id>", "expira": 0 }
  }
}
```

No se guardan contraseñas, claves ni tokens de proveedores.

---

## 3. Protección contra pruebas repetidas

### Capas implementadas

1. **Correo verificado**
   - Identificador principal.
   - Sin verificación, no hay prueba activa.
   - Mismo correo recupera la cuenta original.

2. **Identificador aleatorio de dispositivo**
   - Generado por la aplicación con `crypto`/`Math.random`, no con número de serie físico.
   - Se envía al solicitar, verificar y entrar.
   - Un correo nuevo desde un dispositivo que ya consumió una prueba verificada se rechaza.

3. **Señal mínima de IP**
   - Se guarda `sha256(ip_sal + ip)`.
   - No se guarda la IP en claro.
   - Se usa para detectar abusos, no como identidad personal.
   - Límite elevado para no castigar a varias personas que comparten red.

### Política propuesta para LibraryDS

Este documento **no** decide si SkateDS y LibraryDS comparten prueba. La arquitectura permite dos políticas:

- **Política independiente:** cada app mantiene su propio `free_prueba.json`.
- **Política compartida:** ambas apps apuntan a un registro común con un campo `apps["skateds"]`, `apps["libraryds"]`.

La decisión final requiere autorización expresa. No se ha implementado política cruzada.

### Sesiones simultáneas y aislamiento (batería específica)

- `herramientas/sesiones_aislamiento_prueba.py`: 40/40. Corre contra el código
  REAL (`_api_proyectos`, `_api_audio*`, `_sesion_actual`) con dos cuentas
  Free, una Pro y una Admin.
- Comprueba que **ninguna operación iniciada por una cuenta termina guardando
  resultados en la sesión de otra**: proyectos y audios con el MISMO id en
  cuentas distintas no se pisan, y las peticiones repetidas o intercaladas
  aterrizan sólo en la cuenta que las pidió.
- Una sesión anónima nunca comparte espacio con otra (cada una tiene su propio
  `usuario`).
- Sesión caducada y cookie de sesión cerrada: 401 y no se escribe nada. Cerrar
  sesión no borra los proyectos ni el audio de la cuenta.
- Un `DELETE` de audio sólo puede borrar dentro de la cuenta de la sesión:
  nunca alcanza el audio de otra, aunque coincidan id de proyecto y de tema.
- Un identificador manipulado (id de fichero de otra cuenta) devuelve 404.

Nota honesta: «cambiar de cuenta mientras hay una carga o análisis en curso» y
«cerrar sesión mientras hay operaciones en curso» están cubiertos a nivel de
API (la operación con cookie ajena o caducada se rechaza), pero **no** se han
probado con la interfaz real en dos navegadores abiertos a la vez. Eso queda
para la prueba física.

---

## 4. Caducidad y conservación

- `caduca_ts = inicio_ts + dias_prueba * 86400`.
- `dias_prueba` se lee de `config.json` (`dias_prueba`, por defecto 7).
- El navegador no puede alterar la caducidad: la decisiones las toma el servidor.
- Entrada caducada → `403 prueba caducada`.

Conservación honesta:

- Esta versión **no** ejecuta borrado automático de proyectos.
- El aviso dice explícitamente que no promete una fecha de eliminación.
- La eliminación definitiva debe implementarse como tarea administrativa verificada, con respaldo y recuperación.

---

## 5. Recuperación de datos

### Identidad y sesión

Recuperación entre navegadores/dispositivos ya implementada en local:

- identidad por correo verificado;
- `inicio_ts` y `caduca_ts` conservados en el servidor;
- nuevo dispositivo obligado a reverificar el correo;
- dispositivo ya asociado recupera con token de acceso;
- sesión nueva vinculada al mismo `usuario_id` interno.

### Documentos y proyectos

- Los proyectos se guardan con propietario: `free_<id>`.
- `SAVE`, `LIST`, `LOAD` y `DELETE` filtran por el propietario de la sesión.
- Dos cuentas pueden usar el mismo id de proyecto sin borrarse entre sí.
- Una cuenta no puede cargar ni borrar proyectos de otra por id.

### Audio y análisis

Implementado en local desde v10.3.1:

- **API `/api/audio`**: `POST` con `X-Metodo: SAVE|LIST|DELETE` y el binario en
  el cuerpo; `GET` con `?proyecto=&audio=` para la descarga. Requiere sesión.
- Cada binario queda asociado a **cuenta + proyecto + audio** (`tema.id`).
  El nombre del fichero lo genera el servidor y nunca se usa como credencial.
- **Propiedad verificada en SAVE, LIST, DELETE y GET**: ninguna operación
  acepta un proyecto que no sea de la sesión, así que ni manipulando
  identificadores ni rutas se alcanza audio de otra cuenta.
- **Integridad**: SHA-256 obligatorio y recalculado en el servidor; tamaño y
  tipo comprobados; tope de 64 MB por audio (`MAX_AUDIO_NUBE`). En la bajada el
  cliente vuelve a verificar antes de escribir en IndexedDB.
- El índice (`audio_nube.json`) está en `NUNCA_SERVIR`, con permisos `0600`;
  los binarios no se sirven por ruta estática.
- **Cliente** (`js/motores/audio-nube.js`): sube al guardar la copia del
  servidor y baja al traerla. No sobrescribe un audio local válido, pero
  reemplaza uno corrupto del mismo tamaño; ante fallo de red informa y no
  borra nada.
- **Borrar la copia borra también su audio** (v10.3.3): el `DELETE` de un
  proyecto arrastra sus binarios, sólo los suyos y sólo de esa cuenta. Sin
  esto, el audio quedaba huérfano y ya no se podía borrar, porque la API de
  audio exige que el proyecto siga existiendo.
- Mensajes de interfaz en es, ca, gl y eu, incluyendo el caso parcial
  («la copia del proyecto está guardada, pero faltan N audios»).

Estado honesto de lo probado:

- Propiedad, integridad, duplicados, reemplazo, borrado completo de la copia
  y textos: probados contra el código real del servidor (29/29).
- Recuperación extremo a extremo entre dos dispositivos **simulados** con el
  módulo real del navegador y dos IndexedDB independientes: 19/19.
- **No** probado en navegador real ni en iPhone físico: eso queda pendiente de
  validación manual.

### Pendiente

- Interfaz explícita de “recuperar mis datos” para cuentas Free verificadas
  (hoy la subida ocurre al guardar la copia y la bajada al traerla).
- Prueba de conservación al convertir a Pro.
- Prueba física en iPhone/Safari y en navegadores independientes.

---

## 6. Privacidad

Datos recogidos:

- Correo electrónico.
- Identificador aleatorio de dispositivo.
- Hash de IP.
- Fechas y eventos operativos.

Datos **no** recogidos:

- Contraseñas.
- Números de serie físicos.
- Huella digital invasiva del dispositivo.
- Credenciales de proveedores.

Acceso:

- El registro no se sirve por HTTP.
- Queda en `NUNCA_SERVIR`.
- Permisos `0600`.

---

## 7. Pruebas ejecutadas

Comandos:

```bash
python3 herramientas/free_7d_simulacion_prueba.py
node herramientas/free_aviso_prueba.js
python3 herramientas/smtp_simulado_prueba.py
python3 herramientas/audio_nube_prueba.py
node herramientas/audio_nube_dispositivos_prueba.js
python3 herramientas/sesiones_aislamiento_prueba.py
python3 herramientas/verificar.py
```

Resultado real más reciente (v10.3.5):

```text
free_7d_simulacion_prueba.py          45/45  exit 0
free_aviso_prueba.js                  23/23  exit 0
smtp_simulado_prueba.py               12/12  exit 0
audio_nube_prueba.py                  35/35  exit 0
audio_nube_dispositivos_prueba.js     19/19  exit 0
sesiones_aislamiento_prueba.py        40/40  exit 0
i18n_auditoria.py                     exit 0  sin claves sin definir
verificar.py                           exit 0
```

Incluye:

- solicitud pendiente;
- token generado;
- verificación;
- 7 días exactos;
- token de acceso de un solo uso;
- entrada por `usuario_id` denegada;
- recuperación desde navegador nuevo;
- conservación de inicio y caducidad;
- correo nuevo desde mismo dispositivo;
- IP compartida;
- caducidad;
- propiedad de proyectos entre cuentas;
- no exposición de credenciales ni IP;
- **Pro y Admin no reciben estado de prueba** (`/api/rol`);
- **toda sesión Free recibe la caducidad real** (anónima, con cuenta, con
  registro central y sin él);
- **cambios de cuenta**: Free → Pro, Free → Admin, Pro → Free y recarga;
- **estado persistido antiguo** (`mds.free_inicio`) no despierta el aviso;
- fecha ausente o ilegible sin «Invalid Date» y sin fecha inventada.

---

## 7.1 Defecto corregido en v10.3.5 (el aviso salía en Pro y Admin)

**Causa única de los dos síntomas que se vieron.** En `servidor.py`,
`_api_rol()` preparaba el estado de la prueba con un valor por defecto
`{"activo": True, "restante_s": dias * 86400, ...}` y sólo lo sustituía
cuando el rol era `free`. Para `pro` y `admin` ese valor por defecto
sobrevivía, así que la respuesta del servidor traía `free.activo = true` y
**ninguna fecha**.

El cliente (`js/motores/roles.js`) muestra el aviso cuando
`estado.free && estado.free.activo`, así que:

- con cuenta **Pro** o **Admin** salía el cartel «Prueba gratuita de 7 días»;
- como ese estado no traía `caduca`, `fechaTexto(undefined)` devolvía
  cadena vacía y el texto quedaba **«Tu prueba finalizará el .»**;
- las sesiones Free sin registro central tampoco traían fecha: les pasaba lo
  mismo.

**Qué se cambió**

1. `servidor.py::_api_rol()`: Pro y Admin reciben `{"activo": False,
   "restante_s": 0, "dias": N}` y ningún dato de prueba. Toda sesión Free
   recibe la caducidad calculada **en el servidor** (`inicio + dias * 86400`),
   sea anónima, con cuenta o con registro central.
2. `js/motores/roles.js::avisoFree()`: además de mirar `free.activo`, exige
   que el rol sea `free` y no admin. Es una segunda barrera a propósito: si
   algún día vuelve a colarse un estado de prueba, una cuenta que no es Free
   no ve el aviso.
3. `js/motores/roles.js::fechaTexto()`: comprueba que la fecha sea válida.
   `toLocaleString()` no lanza excepción con fechas inválidas, así que el
   `try/catch` que había no servía de nada y dejaba ver «Invalid Date».
4. Se hizo coherente una rama que decía «expirada» a una cuenta Free recién
   creada y a la vez le ponía una fecha de caducidad futura.

**Fuente de verdad:** sigue siendo el servidor. El navegador sólo envía
cuándo empezó una prueba anónima; la caducidad la calcula el servidor y no se
puede alargar cambiando fechas locales.

**Verificado en navegador real** (servidor 10.3.5 aislado, datos propios):
Free ve el aviso con fecha real; Pro y Admin no lo ven; Free → cerrar sesión
→ Pro no lo muestra ni con `mds.free_inicio` antiguo guardado.

**Desplegado en producción el 2026-10-31 23:24 UTC** (de 10.3.4 a 10.3.5).
El código desplegado es hash a hash idéntico al local, incluidas las dos
funciones corregidas. Queda pendiente la comprobación por rol **en
producción**, porque hace falta iniciar sesión con cada tipo de cuenta y eso
requiere credenciales que no se tienen; ver
`docs/DESPLEGUE-EVALUACION.md` (§ 11).



---

## 8. SMTP: preparación sin activación

Estado actual local:

- No hay `smtp.json` en el entorno de desarrollo.
- `correo_enviar()` devuelve `(False, "SMTP no configurado")`.
- La app lo dice en pantalla y no inventa el envío.

Requisitos para activarlo:

- Panel Admin → Correo.
- Campos obligatorios: `host`, `user`, `password`.
- Opcionales: `port`, `from`, `modo`.
- `modo` válido: `ssl` o `starttls`.
- Gmail y dominios equivalentes usan `starttls`; el resto usa `ssl` salvo indicación.
- Guardar credenciales escribe `smtp.json` con permisos `0600`.
- El fichero está en `NUNCA_SERVIR`.

No se requieren variables de entorno en la implementación actual: la configuración se guarda por el administrador en `smtp.json`.

Falta decidir/autorizar:

- proveedor SMTP real;
- correo remitente;
- política de reenvíos y caducidad;
- prueba real de recepción del token.

Protección implementada:

- los errores SMTP se sanean para no devolver la contraseña;
- el estado de verificación tampoco guarda la contraseña.

## 8.1 Pruebas con SMTP simulado

`herramientas/smtp_simulado_prueba.py` cubre:

- envío STARTTLS simulado;
- destinatario y remitente correctos;
- error SMTP sin filtración de contraseña;
- estado SMTP saneado;
- flujo Free con token simulado;
- ausencia de SMTP declarada honestamente.

No envía correos reales.

## 8. Limitaciones

- SMTP no está configurado en local, por lo que la verificación real por correo no se ha enviado en este entorno.
- Falta probar el enlace recibido por correo en iPhone.
- Falta probar el cambio real de navegador y dispositivo con audio: lo probado en local son dos dispositivos simulados contra el módulo real, no un iPhone ni Safari reales.
- Falta autorizar política compartida con LibraryDS.
- Falta implementar borrado/gracia con recuperación verificada.
- La calidad auditiva de la separación no está validada (no se ha escuchado el resultado).

---

## 9. Recomendación

No desplegar todavía sin:

1. Configurar SMTP válido.
2. Probar verificación real por correo.
3. Probar recuperación de proyecto **con audio** desde otro navegador o dispositivo real.
4. Autorizar política de conservación/eliminación.
5. Confirmar política SkateDS/LibraryDS.

Detalle de preparación: `docs/DESPLEGUE-EVALUACION.md`.
Pruebas manuales paso a paso, con los mensajes exactos y casilla para marcar:
`docs/PRUEBAS-MANUALES-MOVIL-SAFARI.md`.
