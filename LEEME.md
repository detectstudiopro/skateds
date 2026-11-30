# 🎵 MusicDetectStudio

Asistente de **música para patinaje artístico sobre ruedas** (World Skate /
RFEP): música + reglamento + coreografía en una sola app, 100 % local.

**Proyecto independiente de DetectStudio** — no comparte código,
configuración, proveedores ni orquestador.

## Cómo se usa

1. Abrir `index.html` (funciona desde `file://`, sin servidor ni
   instalación).
2. **Proyecto**: elige temporada (reglamento), modalidad, categoría y
   programa → «Nuevo proyecto». El proyecto queda asociado
   permanentemente al reglamento elegido.
3. **Música**: aporta MP3 (A), describe una idea (B) o ambas (C).
   Declara narración (MUS-01) si la hay.
4. **Análisis**: «Analizar todos los temas» → BPM, compás, silencios,
   secciones y puntos de corte naturales (determinista, Web Audio).
5. **Reglamento**: rangos con fuente, fecha y estado
   (✅ confirmado / 🕓 pendiente — nunca se inventa nada).
6. **Composición**: arma fragmentos; «Adaptar» propone soluciones en
   puntos musicales (tú aplicas la que quieras).
7. **Validación**: ✓ Compatible / ⚠ Adaptable / ✕ No compatible con
   detalle por regla. La IA, si la configuras, **solo explica**.
8. **Coreografía**: timeline + propuestas ancladas a cambios reales de
   la música; aceptas o mueves.
9. **Resultado**: resumen y exportación **WAV** renderizada en local.

Todo se guarda en el navegador (JSON en localStorage, audio en
IndexedDB) y se puede exportar/importar como `.json`.

## Qué hay hoy (implementado)

- Entidad proyecto con persistencia completa y reglamento asociado.
- Reglamento **2027 de World Skate cargado** (official, UPDATE JULY
  2026) con fuentes y fechas; 2026 listada sin datos.
- Motores: regulación, análisis, composición, adaptación, validación,
  coreografía, IA (sin configurar), exportación WAV, separación (stub).
- 6 modalidades: Libre, Parejas, Parejas Danza, Solo Dance, Cuartetos,
  Shows (Basic/Intermediate fuera por diseño — no figuran).

## Pendiente / limitaciones

Ver `docs/PENDIENTES.md`. En corto: duraciones con mapeo por categoría
pendiente de confirmación (⚠), Requirements/Dance Book 2027 no
localizados, tonalidad requiere motor externo, MP3 de salida, y
separación de pistas solo si se instala un motor (no recomendable en
este Mac de 8 GB).

## Documentación

- `docs/ARQUITECTURA.md` — estructura y principios
- `docs/FUENTES.md` — URLs, fechas, estados
- `docs/MOTORES.md` — motores, licencias, dependencias
- `docs/PENDIENTES.md` — qué falta y por qué

## Reglas de oro

1. Los datos reglamentarios viven en `reglamentos/<año>/`, nunca en el
   motor. Añadir una temporada = carpeta nueva + entrada en `indice.js`.
2. Nada sin confirmar se muestra como confirmado.
3. La validación es determinista: la IA explica, no decide.
4. Sin dependencias pesadas: la app corre entera en local con Web Audio.
