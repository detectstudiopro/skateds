# El reloj musical — contrato del estado musical compartido

Este documento define **el contrato**: qué campos tiene el estado musical de un
tema, qué significa cada uno, quién lo escribe y quién solo lo lee. Es la ley
del módulo. Código que no lo cumpla está mal, aunque funcione.

Estado: **v1** · Implementado en `js/motores/reloj.js` · Verificado en
`herramientas/reloj_prueba.js`

---

## 1. Por qué existe

Hoy el BPM y la duración se calculan y se guardan **en varios sitios a la vez**:

| Fichero | Qué calcula |
|---|---|
| `js/motores/analisis.js` | BPM, beats, compás, estructura |
| `js/motores/adaptacion.js` | Cuadrar al tiempo reglamentario |
| `js/motores/regulacion.js` | Resolver qué rango aplica |
| `js/motores/composicion.js` | Fragmentos y duración total |
| `js/motores/validacion.js` | Comprobar contra el reglamento |

Cuando el detector de BPM falló (dio la mitad del tempo real) ese error se
propagó **independientemente a cada uno de ellos**. Un dato musical único y
falso, multiplicado por cinco.

Con el reloj musical hay **un solo objeto**, con una versión, y todo el mundo
lee de ahí. Si el BPM cambia, se recalcula la rejilla **una vez** y todos los
módulos ven lo mismo.

## 2. Forma del contrato

```js
{
  v: 1,                    // versión del contrato. Obligatorio.
  id: "tema-3",            // id interno del tema
  nombre: "mi-tema.mp3",
  duracion: 187.412,       // segundos, con 3 decimales. Del audio, no del BPM.

  tempo: {
    valor: 160,            // BPM. NÚMERO, no texto.
    origen: "automatico",  // automatico | manual | corregido | migrado
    confianza: 0.62,       // 0..1. Es una pista, NUNCA una garantía.
    ambiguedad: null,      // ver §5. null, o {tipo:"octava", candidatos:[…]}
    decimales: 1           // si el usuario escribió 160 se guarda 160.0
  },

  segmentos: [             // ver §4. Nunca vacío si hay tempo.
    { i: 0, t0: 0,        // segundos
      t1: 72.0,
      bpm: 160,
      compas: "4/4",
      origen: "automatico" }
  ],

  rejilla: {
    bpm: 160,
    offset: 0.231,         // dónde cae el primer tiempo, en segundos
    confianza: 0.62
  },

  compas: {                // el compás de toda la pista, si es único
    valor: "4/4",
    origen: "automatico",
    confianza: 0.48
  },

  marcas: [],              // marcadores del usuario. Ver §7.

  avisos: [],              // lo que el usuario DEBE saber antes de fiarse.
                           // Ver §6. Los avisos nunca se borran solos.
}
```

### Reglas que no se pueden romper

1. **`v` siempre.** Un estado sin versión no se carga: se migra o se dice que
   no.
2. **`tempo.valor` es un número.** Si el detector no encuentra nada, es
   `null` y `origen` sigue siendo `"automatico"`. **Nunca** se inventa un
   tempo por defecto para «tener algo».
3. **`origen` es obligatorio y es la verdad.** Si el usuario teclea 160, es
   `"manual"`. Si el detector dijo 60 y el usuario lo cambia a 120, es
   `"corregido"`. **Nunca** se escribe `"automatico"` sobre un dato que tocó
   una persona.
4. **`beats` los calcula siempre el reloj**, a partir de `segmentos` y
   `rejilla`. Nadie más.
5. **Los avisos se quedan.** Un tema analysed con ambigüedad de octava
   conserve el aviso mientras la ambigüedad siga sin resolverse.

## 3. Quién escribe y quién lee

| Módulo | Puede escribir | Puede leer |
|---|---|---|
| `reloj.js` | — (es el que valida y normaliza) | — |
| `analisis.js` | `crearDesdeAnalisis()` al terminar un análisis | `de(tema)` |
| Interfaz Música | `fijarTempo()`, `fijarSegmento()`, `añadirMarca()` | `de(tema)` |
| `adaptacion.js` | no | `de(tema)` |
| `validacion.js` | no | `de(tema)` |
| `coreografia.js` | no | `de(tema)` |
| `composicion.js` | no | `de(tema)` |

**Solo `analisis.js` y la interfaz Música escriben.** Si algún otro módulo
necesita cambiar el tempo, pide a la interfaz. Así no hay dos relojes.

## 4. Segmentos de tempo

Una rejilla fija para toda la canción no vale: con un ritardando final se
desincroniza y nada avisa. Por eso el tempo es una **sucesión de segmentos**.

- Siempre hay **al menos un segmento**, que cubre `[0, duracion]`.
- Los segmentos van **seguidos, sin huecos ni solapes**: `segmentos[i].t1 ===
  segmentos[i+1].t0`.
- El último termina en `duracion`.

Si el detector no encuentra cambio de tempo, hay **un solo segmento** con el
BPM global. Eso es honesto, no un fallo.

### Límite del modelo, dicho de antemano

Un segmento tiene BPM **constante**. Un ritardando continuo no se representa
bien: el último tramo queda False si el tempo cae dentro de él. Se acepta a
conciencia, porque:

- Cubre el 90 % de la música de competición.
- Una curva de tempo continua es mucha más complejidad.

Cuando un segmento contenga un cambio dentro, el reloj lo detecta y **avisa**
(§6). El usuario entonces lo parte a mano.

## 5. Ambigüedad de octava

El fallo más importante que se ha encontrado en el detector: una señal
periódica da **la misma correlación** en el retardo de un pulso y en el de dos.
El algoritmo elegía el mayor y se equivocaba la mitad de las veces
(120 reales → 60).

El reloj **no oculta ese problema**: cuando dos candidatos son plausibles, los
guarda todos y avisa.

```js
ambiguedad: {
  tipo: "octava",
  detectado: 60,
  eleccion_automatica: 120,
  confianza_eleccion: 0.55,
  candidatos: [
    { bpm: 120, soporte: 0.94, relacion: 1 },
    { bpm: 60,  soporte: 0.91, relacion: "1/2" },
    { bpm: 240, soporte: 0.58, relacion: "x2"  }
  ]
}
```

La interfaz tiene que **enseñar esto**, no solo el número. Si el usuario elige
60 a mano, `origen` pasa a `"manual"` y `ambiguedad` queda resuelto.

## 6. Avisos

Los avisos son parte del contrato, no un adorno. Son texto con código, para
que la interfaz pueda traducirlos.

| Código | Cuándo salta | Qué significa |
|---|---|---|
| `OCTAVA_AMBIGUA` | Dos candidatos de octava casi igual de fuertes | Puede estar a la mitad o al doble. **Que lo mire quien lo usa** |
| `SIN_TEMPO` | No se encontró pulso | No hay BPM. No se inventa |
| `CONFIANZA_BAJA` | `confianza < 0.35` | El detector no está seguro |
| `CAMBIOS_TEMPO` | Los segmentos tienen BPM distintos | La rejilla es por tramos, no una sola |
| `COMPAS_MIXTO` | Compás distinto al del inicio | Hay cambio de compás dentro |
| `COMPAS_NO_SOPORTADO` | 6/8, 5/4, 7/8 u otro | Se detecta pero el compás no se calcula. **No se inventa** |
| `TEMPO_MANUAL` | El usuario fijó el tempo | Informativo: el dato ya no es automático |
| `DRIFT_SEGMENTO` | La rejilla no cuadra al final de un segmento | Posible ritardando dentro del tramo |

## 7. Marcas

```js
{ t: 102.320,          // segundos, 3 decimales. Obligatorio.
  etiqueta: "Salto",
  beat: 3,             // opcional, dentro del segmento
  compas: 27,          // opcional
  nota: "vuelta al eje" }
```

Una marca se guarda en **segundos**, no en pulsos. Los pulsos son una lectura
del reloj: si el tempo cambia, la marca sigue en su sitio y su pulso se
recalcula. Si se guardara en pulsos, cambiar el tempo movería las marcas, que
es justo lo que no queremos.

## 8. Migración

`migrar(estado)` sube un estado viejo:

| Desde | Qué hace |
|---|---|
| Sin `v` | Es el formato antiguo: `bpm` suelto en el análisis. Se crea `v:1` con `origen:"migrado"` y **aviso** `TEMPO_MANUAL` no: aviso `MIGRADO`. El BPM antiguo puede ser incorrecto: se marca `confianza: 0` |
| `v: 1` | Se devuelve tal cual, validado |

**El dato migrado nunca se da por bueno.** Un proyecto que se guardó cuando el
detector daba la mitad del tempo lleva un BPM que puede estar mal, y no hay
forma de saberlo. Se marca para que el usuario lo mire.

## 9. La biblioteca de referencia

Un detector sin banco de pruebas es una opinión. La biblioteca son pistas con
el tempo y el compás **anotados a mano**, porque son la verdad.

Formato: `biblioteca/musical.json`

```json
{ "version": 1,
  "casos": [
    { "id": "sint-120-4x4",
      "origen": "sintetico",
      "bpm_real": 120, "compas_real": "4/4", "tolerancia_bpm": 1.0,
      "nota": "Pulso plano, sin acento. El caso que rompía el detector." }
  ]}
```

Y las pistas reales van en `biblioteca/audio/` **solo si tú las subes**: este
repositorio no puede contener música con derechos.

Medida con la biblioteca:
`node herramientas/reloj_prueba.js`

Qué se mide, y por qué no basta con clicks:
- Una señal con pulso perfecto **no tiene voz, ni instrumentación, ni ruido de
  sala**. Los clicks dan el **mejor caso**, no el caso normal.
- Por eso el resultado se reporta **separado**: sintético y real. Si solo hay
  sintético, el número dice «bien en el mejor caso» y nada más.
- **Sin casos reales el detector no se puede dar por bueno**, por bueno que
  salga el sintético.

## 10. Lo que este contrato NO decide

- **Si la rejilla sigue un ritardando continuo.** Ver §4: no, y a conciencia.
- **Si se detectan cambios de compás con fiabilidad.** El contrato los admite;
  detectarlos es otro trabajo (27.3) y no se finge.
- **Qué compases se soportan.** El contrato los admite todos como texto; el
  cálculo de rejilla es del reloj y avisa cuando no sabe (27.4).
- **Dónde se guarda el audio.** No es de este contrato: el audio va en
  IndexedDB (`mds_audio`) y el reloj solo guarda números.