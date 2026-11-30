# POLÍTICA DE PRIVACIDAD DE SKATEDS

> **Estado:** corregida y comprobada contra el código real de SkateDS el
> 11 nov 2026. El texto por defecto de la aplicación ya es este, y está
> traducido a catalán, euskera y gallego (clave `comun.politicaDefecto` en los
> diccionarios).
>
> **Lo que sigue pendiente de ti:** el **nombre y el correo del responsable**.
> No se inventan: donde irían, la app sigue diciendo que el texto definitivo se
> publica desde Administración → Configuración. Cuando me los des, los pongo y
> quedan listos para pegar en el panel.

## El texto (español)

**POLÍTICA DE PRIVACIDAD DE SKATEDS**

**1. Qué datos se guardan y para qué.**
SkateDS guarda lo necesario para que la aplicación funcione: tu usuario, tu
correo, tu contraseña (guardada como hash con salt, nunca en claro), el idioma y
el rol de la cuenta, tus proyectos y músicas, el registro de uso de la IA (qué
función usaste y cuándo, nunca el contenido completo de tus peticiones), y las
sesiones abiertas. La prueba gratuita guarda además el correo, un identificador
del dispositivo y una IP resumida, solo para evitar abusos. No se recogen datos
con fines comerciales ni de publicidad.

**2. Quién más trata tus datos.**
SkateDS no vende datos ni los cede a terceros con ánimo de lucro. Para poder
funcionar, algunos proveedores tratan los datos imprescindibles: OuiHeberg
(alojamiento del servidor, donde se guardan los archivos), Google (inicio de
sesión con cuenta Google, si lo usas, y Google Drive para las copias de
seguridad, si el administrador las activa), el servicio de correo (Gmail) que
envía los códigos de verificación y las claves Pro, y —solo si el administrador
configura un proveedor de IA— el proveedor elegido (por ejemplo NVIDIA, Groq o
Vireonix), que recibe únicamente el texto de la petición que tú hagas. Puedes
consultar en todo momento qué proveedores hay activos en el panel de
administración.

**3. Tus derechos y cómo ejercerlos.**
Puedes pedir el acceso, la corrección, la supresión, la oposición, la limitación
o la portabilidad de tus datos escribiendo al administrador de la aplicación; no
hace falta ningún formulario. Lo que ocurre entonces, dicho con claridad: el
administrador puede borrar tu cuenta desde el panel (Administración → Usuarios).
Las cuentas creadas por correo sin contraseña se bloquean en lugar de borrarse, y
tus proyectos guardados no se borran automáticamente con la cuenta: puedes pedir
que se borren también. SkateDS no dispone todavía de un borrado automático desde
la propia cuenta: es una gestión que hace el administrador.

**4. Uso fraudulento.**
Compartir claves, suplantar a otra persona o usar la aplicación de forma
automatizada y abusiva es motivo de bloqueo inmediato del acceso y de revocación
de las sesiones abiertas.

**5. Clave Pro.**
La clave Pro es de un solo uso, queda ligada al dispositivo en el que se activa
por primera vez y dura 365 días desde su activación. Si la pierdes, el
administrador puede reenviártela desde el panel.

---

## Comprobación de las cinco afirmaciones anteriores

| Afirmación original | ¿Era cierta? | Qué se ha hecho |
|---|---|---|
| 1. «Tus datos se usan SOLO para uso comercial» | **No.** Los datos se usan para prestar el servicio (acceso, códigos, claves, avisos), no con fin comercial. | Corregido: se dice para qué se usan de verdad. |
| 2. «No vendemos ni compartimos tus datos con terceros» | **No, tal como estaba escrito.** No se *venden* ni se *ceden*, pero OuiHeberg, Google (OAuth y Drive), Gmail y los proveedores de IA **tratan** datos. | Corregido: se distingue venta / cesión / tratamiento necesario y se nombran los proveedores reales. |
| 3. «Puedes darte de baja y pedir la eliminación… escribiendo al administrador» | **A medias.** La baja existe, pero la hace el administrador desde el panel; las cuentas creadas por correo se **bloquean**, no se borran; y los proyectos **no** se borran con la cuenta. | Corregido: se describe el procedimiento real y sus límites, sin prometer un borrado automático que no existe. |
| 4. «El uso fraudulento… motivo de revocación inmediata del acceso» | **Sí.** Está implementado (bloqueo de usuario y revocación de sesiones). | Se mantiene. |
| 5. «La clave Pro es de un solo uso y dispositivo, y dura 365 días» | **Sí.** Verificado en `clave_pro_activar_registro()` (un uso, ligada al dispositivo) y `pro_hasta_ts = time.time() + 365*86400`. | Se mantiene. |

## Discrepancias y decisiones (documentadas, no cambiadas en silencio)

1. **No se ha tocado la configuración de copias ni las condiciones comerciales
   Pro.** Solo se ha corregido el texto.
2. **El texto guardado en producción** (`datos/config.json`) era el antiguo, con
   la marca vieja. Como la política son *datos*, la corrección tiene dos partes:
   el valor por defecto del código (hecho) y una **migración al leer**: si lo
   guardado sigue siendo el texto de MusicDetectStudio, se muestra el actual.
   Un texto propio y ya corregido se respeta tal cual. No se escribe nada en
   disco sin que el administrador guarde.
3. **Falta el responsable.** Los sitios donde irían su nombre y su correo se
   indican como pendientes; no se inventan.

## Cómo se publica el texto definitivo

1. Administración → Configuración → «Política de privacidad».
2. Pegar el texto (en español o en el idioma que corresponda) con el nombre y el
   correo del responsable ya dentro.
3. Guardar.
