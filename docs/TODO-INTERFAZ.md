# MusicDetectStudio — Mejoras de interfaz

## Hecho (2026-10-02)

1. **Selector de "Tipo de reglamento"** — implementado. Despues de
   Temporada aparece **Tipo** con: `World Skate`, `RFEP (España)`,
   `Catalana (FCP / Fecapa)` (solo las federaciones con datos de niveles
   conectados). Gobierna el resto en cascada:
   - **Modalidad** WS: Libre, Parejas Artisticas, Parejas Danza, Solo
     Dance, Cuartetos, Shows y **PAL (patinaje en linea)**.
     **`precision` eliminado** (no existe en Espana).
   - **Modalidad** RFEP: las mismas, marcadas como *pendiente* (las
     traducciones estan descargadas, falta codificarlas como datos).
   - **Modalidad** Cataluna: **Lliure, Solo Dance, Xou** (las que publica).
   - **Categoria** Cataluna: **Nivell 1 a Nivell 10** con su duracion real
     (p. ej. Nivell 3 = 2'00"+-5" -> 120 s, rango 115-125) y estado explicito.
     Nivell 10 sale honesto en "pendiente" (no publica duracion local).
   - **Programa**: en autonomicas **vacio** (no publican programas
     propios: no se inventa nada).
   - El motor resuelve con
     `rango(temporada, categoria, modalidad, programa, marco)` y devuelve
     siempre estado + fuente.
2. **Reglamentos autonomicos conectados** — ya no estan solo
   documentados: el motor los usa via `niveles` (Cataluna ya; el resto
   espera datos de niveles confirmados).
3. **Tamano del desplegable "Sexo"** — igualado al de los cuadros de texto
   (34 px) con CSS.
4. **"Guardar" refresca el resumen** — ahora muestra
   `Temporada: 2027 · Tipo: World Skate` y
   `Programa: corto · categoria: Junior · modalidad: libre`.

## Notas

- El marco elegido se guarda en el proyecto (`programa.marco`).
- **PAL** aparece pero sus duraciones estan *pendientes*: el reglamento
  oficial de Inline 2027 esta descargado (`mds_e2e/ws_inline.txt`) pero sin
  codificar.

## Pendiente del usuario

- Su cuenta real (hoy `prueba_ia` / `PruebaIA2026!`), numero de Bizum y
  SMTP de Gmail, todo desde Admin -> Configuracion.

## Pendiente tecnico

- Codificar el reglamento **Inline 2027** (PAL) como datos.
- Codificar las traducciones **RFEP 2027** como datos (ya descargadas).
- Conectar mas federaciones (Valenciana, Gallega, Vasca...) cuando tengan
  niveles/ duraciones confirmados.