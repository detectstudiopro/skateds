# Despliegue del parche v15.15.5 — error del puerto auxiliar

**Estado:** DESPLEGADO el 12 nov 2026 (autorización expresa del usuario).
**Versión activa en producción: 15.15.5.** Registro completo de la operación:
`docs/DESPLEGUE-15.15.5-REGISTRO.md`.

## 1. Qué corrige

```
Exception in thread Thread-1 (_servir_tambien_en_puerto_panel):
File "/home/container/skateds/servidor.py", line 12133,
in _servir_tambien_en_puerto_panel
    if PUERTO_HTTP == PUERTO_PANEL:
NameError: name 'PUERTO_HTTP' is not defined
```

**Causa raíz:** `PUERTO_HTTP = puerto` se asignaba dentro de `main()` (variable
local); el hilo es una función de módulo y la leía como global. El servidor
principal arrancaba igual (por eso la app funcionaba), pero el hilo moría en
cada arranque.

**Corrección:** el puerto se pasa como argumento al hilo (`args=(puerto,)`); se
elimina el estado global mutable; se registra en `datos/servidor.log`.

## 2. Por qué el puerto auxiliar existe y sigue haciendo falta

| Dato | Valor | Cómo se comprobó |
|---|---|---|
| Puerto de la app | **8206** | único puerto HTTP que abre el proceso (introspección de `/proc/net/tcp` dentro del contenedor) |
| `MDS_PUERTO` en el contenedor | **no definido** | `/proc/18/environ` del proceso vivo |
| `PORT` en el contenedor | **no definido** | ídem |
| Puerto del proxy HTTPS | el que publica OuiPanel (no lo ve la app) | la app sólo escucha 8206 |

Con esa configuración el hilo auxiliar **no actúa** (puerto propio == puerto del
panel). Se mantiene como red de seguridad: si algún día el panel asigna otro
puerto y un servidor de estáticos se queda con el 8206, el hilo lo recupera en
cuanto queda libre, con cada intento anotado.

## 3. Archivos a subir

| Fichero | Origen local | Destino |
|---|---|---|
| `servidor.py` | raíz del repo | `/home/container/skateds/servidor.py` |
| `version.txt` | raíz del repo | `/home/container/skateds/version.txt` |
| `sw.js` | raíz del repo | `/home/container/skateds/sw.js` |
| `index.html` | raíz del repo | `/home/container/skateds/index.html` |

( Los mismos 4 de siempre; `nucleo_ia/` y el router **no cambian**.)

## 4. Procedimiento

1. Copia remota previa (SFTP, solo lectura) de los 4 ficheros →
   `/tmp/backup-previo-v15-15-5-<fecha>` + copia duradera en
   `backups_locales/pre_v15_15_5_<fecha>`.
2. Subir los 4 ficheros (1 sesión SFTP por fichero, 8 reintentos).
3. Verificar SHA-256 remoto == local.
4. Comprobación estructural (AST): `Manejador` con 166 métodos y
   `do_GET`/`do_POST`/`end_headers` dentro.
5. **Tú** reinicias en OuiPanel.
6. Comprobaciones: `datos/servidor.log` (arranque e hilo sin errores),
   `GET /`, `POST /api/rol` y `POST /api/salir` sin 501, versión 15.15.5,
   panel con Admin, FreeLLMAPI operativa.

## 5. Rollback

```bash
cd prod-v15-14-2
./revertir-v15-15-2.sh /tmp/backup-previo-v15-15-5-<fecha>
# → reiniciar en OuiPanel
```

Devuelve `servidor.py`, `version.txt`, `sw.js` e `index.html` a 15.14.2 y retira
`flm_arranque.py`. No toca datos, credenciales ni LibraryDS.

## 6. Comprobaciones hechas en local antes de preparar esto

| Prueba | Resultado |
|---|---|
| `main()` arranca sin excepciones | ✓ |
| Hilo con puerto propio == panel (caso real) | termina limpio, no abre nada |
| Hilo con puerto propio ≠ panel y 8206 ocupado | reintenta sin morir |
| Hilo con 8206 libre | lo toma y lo anota |
| `datos/servidor.log` | registra puerto pedido, bind e hilo |
| AST de la clase | 166 métodos, ninguno fuera |
| `herramientas/verificar.py` (comprobación estructural) | sin fallos |
