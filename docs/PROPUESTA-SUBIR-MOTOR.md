# Propuesta: qué debería subir `subir.sh` cuando haya motor vendorizado

**Estado: APLICADA en local (v13.4.1), NO desplegada.** `despliegue-pi/subir.sh`
ya lleva el cambio; este documento explica qué se cambió, por qué y cómo se
vuelve atrás. La copia previa está en
`despliegue-pi/subir.sh.bak_pre_motor_*`. **No se ha ejecutado contra producción.**

## 1. Lo que hace hoy (comprobado en el código)

`subir.sh` copia el árbol **fichero a fichero** (`copiar_arbol`), y filtra solo
dos cosas:

```sh
find "$origen" -type f ! -name '.DS_Store' ! -path '*/__pycache__/*'
```

Las carpetas que sube son `js css reglamentos content-sheets docs img
herramientas`, más los ficheros sueltos `servidor.py backup.py index.html
renovar-cert.sh version.txt manifest.webmanifest sw.js`.

Dos consecuencias reales, ninguna de ellas nueva:

1. **Sube también los `.bak*` y los `.wip_*`.** Hoy hay 178 ficheros así en
   producción (100 `.bak_pre_*`, 78 `.bak-2*`), porque esto es lo que ha hecho
   siempre. No rompe nada —son ficheros que nadie carga—, pero sube basura en
   cada despliegue y ocupan sitio en la Pi.
2. **No subiría `motor/`**, porque no está en la lista. Si el motor se
   vendoriza (apartado 14 de `IMPORTADOR-URL-ARQUITECTURA.md`), el procedimiento
   tendría que incluir la copia a mano, y eso es justo lo que conviene evitar:
   un paso manual que alguien olvidará y del que no quedará rastro.

## 2. Lo que se ha aplicado

Un cambio en el `find` de `copiar_arbol`:

```sh
# Antes
find "$origen" -type f ! -name '.DS_Store' ! -path '*/__pycache__/*'
# Después
find "$origen" -type f ! -name '.DS_Store' ! -path '*/__pycache__/*' \
                ! -name '*.bak*' ! -name '*.wip_*'
```

y `motor` en las carpetas de código:

```sh
CARPETAS_CODIGO="js css reglamentos content-sheets docs img herramientas motor"
```

**Defectos encontrados al comprobar el comportamiento real, y resueltos:**

1. **La copia no era segura ante interrupciones.** Se hacía con un `cp` directo:
   un corte a mitad deja un fichero a medias en la Pi, que seguiría ahí entero
   para todo el mundo. Ahora se copia a `<fichero>.subiendo` y se **renombra**
   con `mv`: el destino se ve entero o no se ve.
2. **La limpieza de esos temporales solo alcanzaba el primer nivel.** Con
   `rm -f "$destino"/*.subiendo` un temporal en una subcarpeta se quedaba para
   siempre. Ahora es un `find "$destino" -name '*.subiendo' -delete`.
3. **`motor/` hacía ruido si aún no existía.** El bucle llamaba a `copiar_arbol`
   igual; ahora, si la carpeta no está, avisa y sigue (y lo dice en el paso 2):
   «AVISO: no hay motor/ que subir», con el comando para generarlo.
4. **Permisos.** Los ficheros del motor se marcan `a+rX` en los dos destinos,
   como ya se hacía con `run.sh`.

## 3. Consecuencias, una por una

| Cambio | Consecuencia | Quién lo nota |
|---|---|---|
| Excluir `*.bak*` | Las copias de seguridad **dejan de subirse**. Se quedan en la Mac, que es donde están de verdad. Producción se queda con las 178 que ya tiene: **no se borra nada allí**. | Nadie. Ninguna funcionalidad las usa. |
| Excluir `*.wip_*` | Igual: trabajo a medias que no debe llegar a producción. | Nadie. |
| Incluir `motor` | El motor de importación sube con el resto del código (9,5 MB). | El importador de URL, que hasta ahora no funcionaba en producción. |

## 4. Cómo se recupera si algo va mal

- **Si el cambio en el `find` diera problemas**: es una línea; volver a la
  anterior devuelve el comportamiento exacto de hoy. No pierde ninguna copia de
  la Mac.
- **Si subir `motor` diera problemas**: borrar `/share/musicdetectstudio/app/motor`
  y reiniciar el addon. La app arranca igual: `servidor.py` solo añade esa
  carpeta al camino si existe.
- **Los `.bak*` que ya están en producción** no se tocan con este cambio; si
  algún día se quieren limpiar, eso es otra decisión, con su propia copia
  previa.

## 5. Cómo se ha demostrado

`herramientas/subir_motor_prueba.sh` (21 comprobaciones) saca la lista y la
función **reales** del script y las prueba contra un proyecto de mentira:

| Comprobación | Resultado |
|---|---|
| `motor/` se incluye (1049 ficheros) | ok |
| ficheros normales del proyecto | ok |
| `*.bak*` excluidos | ok |
| `*.wip_*` excluidos | ok |
| `__pycache__` sigue fuera | ok |
| `outputs/` no entra en el ámbito ni se altera | ok |
| repetir la subida: mismos ficheros y contenido idéntico byte a byte | ok |
| un corte anterior deja el destino entero, no a medias | ok |
| la estructura copiada permite `import yt_dlp` (intérprete aislado) | ok |

Está registrado en `verificar.py`. Si alguien cambia el script y la extracción
deja de encontrar la lista o la función, la prueba falla en vez de callarse.

## 6. Lo que falta para desplegarlo

Autorización expresa. El cambio está en local y probado; **no se ha ejecutado
contra producción** y `subir.sh` no se ha lanzado.
