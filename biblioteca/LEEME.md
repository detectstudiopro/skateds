# Biblioteca de referencia

Aquí van los casos con el tempo y el compás **reales**, para poder decir si el
detector funciona o solo parece funcionar.

## Por qué esto es lo más importante del punto 27

El detector se puede hacer que dé el BPM perfecto con **pulsos sintéticos**,
que no tienen voz, ni instrumentación, ni armonía, ni ruido de sala. Con eso
sale un número precioso que no dice nada sobre la música de verdad.

La diferencia se mide al revés: **sin pistas reales anotadas a mano, el
detector no se puede dar por bueno**, por bueno que salga el sintético. Por eso
`herramientas/biblioteca.js` mide los dos por separado y nunca los suma en un
único porcentaje: mezclarlos sería esconder el dato que importa.

## Cómo llenarla

1. Copia aquí entre 15 y 20 pistas en `audio/`. **Coge música varied**: con
   voz, con piano, con batería, con sintetizador, alguna muy lenta y alguna
   rápida. Los casos difíciles son los que tienen rubato o un compás distinto
   en la mitad.
2. Anota el BPM y el compás de cada una **a mano**. La forma fiable es la
   palmada: ponla, mide diez pulsos, cuenta cuánto dura. Si no cuadra a la
   primera, está mal anotada.
3. Anótalo en `musical.json`:

```json
"reales": [
  { "id": "tema-01", "fichero": "audio/tema-01.mp3",
    "bpm_real": 128, "compas_real": "4/4",
    "tolerancia_bpm": 1.0,
    "nota": "anotado a mano; comprobados 10 pulsos = 4,69 s" }
]
```

4. Mide:

```bash
node herramientas/biblioteca.js
```

## Aviso importante sobre los derechos

**Las pistas no se suben a este repositorio.** Son música con derechos, aunque
sean tuyas o de la biblioteca del club. Esta carpeta se queda en tu ordenador.
El repositorio guarda el `musical.json` con las anotaciones, que es lo
necesario para reproducir la medición.

## Qué debe pasar para dar el punto 27.1 por bueno

- Los sintéticos: todos correctos (salvo los casos marcados como difíciles).
- Los reales: **al menos 8 de 10 dentro de la tolerancia**, y ninguno con
  error de octava sin avisar.

Si algún caso real falla, el detector **no está listo**, aunque el sintético
dé 100 %.
