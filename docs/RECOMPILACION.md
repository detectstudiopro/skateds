# Recopilación automática de normativa

Cómo encuentra MusicDetectStudio los reglamentos de World Skate, la RFEP y las
federaciones españolas, sin depender de una lista de direcciones escrita a mano.

## Qué había antes

22 direcciones fijas escritas dentro de los ficheros de datos, y para
comprobarlas se mandaba una petición `HEAD` a cada una. Eso solo funcionaba
mientras nadie renombrase un fichero ni moviese una página, que es justo lo que
pasa cada temporada.

## Qué hay ahora

`herramientas/descubridor.py` busca los reglamentos por su cuenta. Tres cosas
que cambian:

1. **Se descubre, no se supone.** Se parte de páginas de las que se deducen los
   documentos (índices, sitemaps, avisos), no de direcciones concretas.
2. **Cada documento tiene identidad propia**, no su dirección. Si la federación
   renombra `NORMATIVA2026.pdf` a `normativa-2026.pdf`, sigue siendo el mismo
   reglamento y conserva su historial.
3. **Se comprueba el contenido, no la fecha.** Un PDF resubido con otro sello de
   fecha puede ser idéntico; la huella del texto lo distingue de un reglamento
   que ha cambiado de verdad.

## Los tres caminos de búsqueda

| Camino | Cómo | Dónde funciona |
|---|---|---|
| `sitemap` | El sitio publica `sitemap.xml`; se lee entero. Si es un índice, se baja un nivel | World Skate, FMP, FPCV, Gallega, FPCYL, Andaluza |
| `html` | Se recorren los índices y, de sus enlaces, los que parecen sección de reglamentos | Todas las autonómicas |
| `ajax` | Endpoints públicos que el propio sitio usa para listar (el listado de eventos de la RFEP) | RFEP |

### El caso de World Skate: PDF sin extensión

World Skate usa el componente *Phoca Download* y sirve sus reglamentos así:

```
/artistic/about/regulations/category/1783-....html?download=8972:general-2027-official
```

Acaba en `.html`, pero descarga un PDF de 1,3 MB. **Si solo se mirase la
extensión, de World Skate no se descubriría ni un reglamento.** El motor
reconoce los finales `?download=`, `?file=`, `?adjunt=` y usa el nombre de
detrás de los dos puntos, que es el nombre real que le pone el sitio.

### El caso de la Catalana: no se entra

`fcpatinatge.cat` declara en su `robots.txt`:

```
User-agent: *
Crawl-delay: 1000
```

Es decir, **1000 segundos (16 minutos 40) entre peticiones**. A ese ritmo no se
puede recorrer un sitio. El motor **no entra**, y deja escrito por qué. No
recorta la espera, no la acelera y no busca una fórmula para saltarla.

> Esto es un fallo que se tuvo y se corrigió: al principio la espera se
> recortaba a 5 segundos «para no perder tiempo». Recortar un `robots.txt` no es
> una decisión de estilo, es no respetar una condición de acceso. Los 225
> documentos que se habían recogido de esa web con el criterio equivocado se
> borraron y el registro se rehizo.

## Qué se respeta siempre

Estas reglas están en el motor, no son opciones:

- Se lee el `robots.txt` de cada sitio **antes** de pedir nada, y se aplica su
  `Disallow` y su `Crawl-delay` tal cual.
- Se identifica cada petición con un nombre claro y una dirección de contacto.
  Un rastreador sin identificar acaba bloqueado, y con razón.
- Paso lento: 2 s entre peticiones al mismo sitio, o más si el sitio lo pide.
- Peticiones condicionales (`If-None-Match` / `If-Modified-Since`). Si el
  servidor dice «igual», no se baja el fichero entero.
- Solo `http`/`https`. Nunca se intenta iniciar sesión, nunca se mandan
  usuarios o contraseñas, nunca se accede a lo privado.
- Si un sitio dice que no, se anota que no y se sigue con los demás.

## Dónde está cada cosa

| Qué | Dónde |
|---|---|
| Los 21 organismos y sus semillas | `ORGANISMOS` en `herramientas/descubridor.py` |
| El registro de lo encontrado | `DATOS/registro_normativa.json` |
| El progreso del trabajo en curso | `DATOS/descubrimiento_estado.json` |
| La pantalla (solo admin) | Panel Admin → «Recopilación de normativa» |
| Cómo lanzarlo a mano | `python3 herramientas/descubridor.py --descubrir fep` |

## Qué guarda de cada documento

Para poder auditar de dónde salió cada dato, cada entrada lleva:

| Campo | Qué dice |
|---|---|
| `url`, `url_final` | De dónde se pidió y dónde acabó |
| `metodo` | Cómo se encontró (`sitemap`, `html:<página>`, `ajax:<endpoint>`) |
| `descubierto` | Cuándo se vio por primera vez |
| `temporada` | El año que declara **el documento** |
| `temporada_del_nombre` | El año que decía **el nombre del fichero** |
| `temporadas_coinciden` | Si ambos coinciden, o no se puede saber |
| `sha256_texto` | Huella del **contenido** (normalizada: sin acentos, sin números de página) |
| `sha256_archivo` | Huella del fichero |
| `estado` | `nuevo`, `igual`, `CAMBIADO`, `primera_lectura` |
| `cambios` | Historial: fecha y huella anterior / nueva |
| `copia_de` | Si es el mismo texto que otro documento |
| `pertinencia` | Puntuación 0-100 de lo probable que sea normativa de patinaje |
| `texto_extraible` | `false` si el PDF es escaneado y no se puede leer |

Todo eso se descarga desde la propia pantalla
(**Descargar el registro completo**) en JSON llano, y se puede abrir y auditar
sin la app.

## Cómo se sabe si un documento ha cambiado de verdad

Tres comparaciones, de la más fuerte a la más débil:

1. **Huella del texto.** Si coincide, el reglamento no ha cambiado, aunque el
   fichero «parezca» nuevo.
2. **Huella del fichero.** Si cambia pero el texto no, es otro formato.
3. **Fecha y tamaño** que dice el servidor. Es lo más débil: un servidor puede
   dar fecha nueva sin que cambie nada.

La huella del contenido se normaliza (minúsculas, sin tildes, números
sustituidos por `#`) para que dos PDF equivalentes den la misma huella y un
cambio de paginación no parezca un cambio normativo.

## Lo dudoso no se tira

Un documento con poca pinta de normativa **no se borra**: se guarda con su
título y se marca `dudoso` (puntuación menor de 25). El motivo es que un
buscador de palabras no ve un «Real Decreto», que no lleva la palabra
«reglamento» y puede ser justo lo que se busca. Que lo quite una persona
leyendo el título, no una lista de palabras.

## El ritmo

| Cada cuánto | Qué hace | Por qué |
|---|---|---|
| 6 horas | **Comprobar**: mira si lo que ya hay ha cambiado | Barato: son peticiones condicionales |
| 1 semana | **Descubrir**: sale a buscar documentos nuevos | Caro: hay PDF de 13 MB |
| 2 organismos por pasada de descubrir | Va dando la vuelta a la lista | Reparte el trabajo en el tiempo |

Espera media hora al encender, para no competir con el arranque de la app.

**Abrir la pestaña nunca espera.** La lista se pinta al instante porque se lee
del fichero de registro; el rastreo va en un hilo aparte que va escribiendo su
progreso en otro fichero.

## Estructuras que se han encontrado

| Sitio | Qué hace | Cómo lo resuelve el motor |
|---|---|---|
| World Skate | PDF tras `?download=NNNN:slug`, sin extensión | Reconoce finales de descarga y usa el slug |
| RFEP | Listado por evento vía endpoint público | Estrategia `ajax` |
| Catalana | `Crawl-delay: 1000` | No entra; lo deja escrito por qué |
| Andaluza | `fapatinaje.org` no sirve TLS; el sitio real es `web.fapatinaje.org` | Se usa el dominio que responde |
| Aragonesa | `/reglamentos/` da 404; lo real está en `/organigrama/reglamentos/` | Semilla corregida tras comprobarlo |
| Vasca | Página de reglamentos **vacía**; su archivo es una app JavaScript sin listado público | Documentado como no obtenible |
| Sk8 Info | Devuelve **403** a lo automatizado | Documentado; no se intenta esquivarlo |

## Un aviso sobre el coste

World Skate es un caso aparte: su sitemap son 27 KB de HTML, y llegar a los PDF exige
recorrer tres niveles y bajar 30 documentos de 1 a 6 MB cada uno. Una pasada
completa de World Skate tarda **unos 2 minutos**. La de todos los organismos, del
orden de **15 minutos**. Por eso va en segundo plano y por eso el planificador
reparte el trabajo: una sola vez por semana y a dos organismos por turno.