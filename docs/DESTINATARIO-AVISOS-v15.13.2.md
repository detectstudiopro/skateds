# Destinatario de los avisos de copia — v15.13.2

**Fecha:** 11 nov 2026 · **Producción:** v15.13.1 en disco (sin reiniciar aún).

## Causa raíz

`backup.py::_destino_admin()` decidía a quién avisar así:

1. cogía el correo de **cualquier administrador**, **sin validarlo**;
2. solo recurría a la cuenta de correo (SMTP) si la lista quedaba **vacía**.

En producción hay cinco administradores: **cuatro con el correo vacío y uno con
`admin@local.test`**. Como la lista no quedaba vacía, el sistema **nunca llegaba
a la cuenta real** (`detect.studio.pro@gmail.com`) y todos los avisos se
dirigían a un dominio que no existe, que Gmail rechaza.

## De dónde salía `admin@local.test`

Del **campo `email` del administrador en `datos/usuarios.json`**, puesto cuando
la cuenta se creó en la instalación local. No viene de variables de entorno, ni
de plantillas, ni de la configuración de copias. Es un dato de usuario: **no se
ha tocado**.

## Corrección (en el origen, no una excepción)

Los correos de administrador se pasan por `correo_destino_valido()`, que ya
rechaza dominios reservados (`.test`, `.invalid`, `.localhost`, `.example`,
`.local`) y direcciones mal formadas. Si no queda ningún administrador con
correo válido, se usa la **cuenta de correo configurada** (`smtp.json`), también
validada. Si tampoco existe, **no se envía nada** y queda en el registro. No se
inventa ni se sustituye ningún destinatario.

Resultado en producción: `admin@local.test` se descarta → se usa
`detect.studio.pro@gmail.com`, que es a la vez **remitente y destinatario**.

## Remitente

Sin cambios: `SkateDS <detect.studio.pro@gmail.com>`. Ni la cuenta Gmail, ni las
credenciales SMTP, ni la autenticación se han tocado.

## Pruebas (`herramientas/correos_prueba.py`, 32/32)

Nuevas, con el caso real de producción:

| Comprobación | Resultado |
|---|---|
| Con administradores sin correo válido → se usa la cuenta real | ✅ |
| `admin@local.test` ya no se usa en ningún caso | ✅ |
| Con administradores con correo válido → se les avisa a ellos (sin duplicados) | ✅ |
| Sin ningún correo válido → no se inventa destinatario | ✅ |
| Dominios reservados (`.test`, `.invalid`, `.localhost`, `.example`, `.local`) rechazados | ✅ |
| Remitente visible `SkateDS <cuenta>` | ✅ |
| Fallo del correo no invalida una copia correcta | ✅ |
| Copia fallida no genera correo de éxito | ✅ |
| HTML + texto plano con todos los datos, sin truncamientos | ✅ |

## Pendiente

**Entrega real:** no se ha enviado ningún correo. Requiere desplegar y reiniciar.
Cuando esté desplegado, la prueba controlada es pulsar «Hacer copia ahora» y
comprobar que llega a `detect.studio.pro@gmail.com`; **aviso antes de ejecutarla
por si prefieres hacerla tú**.

## Reversión

`./revertir-v15-13-2.sh /tmp/backup-previo-v15-13-2-<fecha>` + reinicio. No toca
datos, credenciales ni la copia de Google Drive.
