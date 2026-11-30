# Roadmap J — dependencias reales (revisión 2026-11-01)

El mapa maestro (`docs/MAPA-MAESTRO.md`) da por bloqueados varios J con la
dependencia «F13». **F13 está implementado** (memoria del proyecto, con sus
pruebas), así que esos J ya no están bloqueados por ella. Este documento deja el
estado real al día para no dejar tareas paradas por una dependencia que ya no
existe.

Estado comprobado en el código y en el propio mapa, no supuesto.

## Dependencias, una por una

| Capacidad | Estado real | Pruebas |
|---|---|---|
| **F13** · Memoria del proyecto (qué se probó y por qué se descartó) | ✅ **implementada** | 49 ✔ |
| **D10** · Histórico de uso de una pieza | ❌ **sin implementar** — el modelo de datos no está definido y no se inventa | — |
| **A8** · Onda y espectro por franjas con caché | ✅ implementada | 91 ✔ |
| **E5** · «Describir una idea» → criterios con su traza | ✅ implementada | 38 ✔ |
| **E7** · IA como equipo (productor, editor, crítico, director) | ❌ sin implementar | 0 |
| **E8** · Cuotas y límites: registrar y avisar, nunca inventar | ❌ sin implementar | 0 |
| **G1** · Ciclo de copia con verificación | ✅ implementada | ver 0.5 |
| **J1** · Timeline coreográfica ligada a música | ✅ completado (v2.31.0) | — |
| **J6** · Sincronización y ensayo con notas | ⚠️ **motor hecho, UI pendiente** (v2.38.1) | — |
| **B7** · Deshacer / rehacer | ✅ implementado | 145 ✔ |
| **B8** · Versiones de montaje | ✅ implementado | 87 ✔ |

## Los J, con su bloqueo real

| J | Dependencia que dice el mapa | Bloqueo real hoy | ¿Se puede avanzar? |
|---|---|---|---|
| **J4** · Biblioteca inteligente ampliada | D6 ✔, D7 ✔, **D10 ❌** | **Sí, de verdad**: D10 no está | ❌ Bloqueado |
| **J8** · What-if + historial creativo | F13 | Ninguno | ✅ **Sí** |
| **J9** · Perfil artístico del proyecto | F13, E5 | Ninguno | ✅ **Sí** |
| **J12** · Vídeo con timeline y revisión temporal | J1 ✔, A8 ✔ | Ninguno técnico; **vídeo es decisión de producto** | ⚠️ A medias |
| **J13** · Modos entreno / precompetición / competición | J1 ✔, J6 | Falta la UI de J6 | ⚠️ Parcial |
| **J14** · Paquete de competición | J13, G1 ✔ | J13 sin hacer | ❌ Bloqueado |
| **J15** · IA como equipo con failover | E7 ❌, E8 ❌ | **Sí, de verdad**: E7 y E8 no están | ❌ Bloqueado |

## Qué significa esto en la práctica

- **J8 y J9 tienen vía libre técnica.** Su dependencia (F13, memoria del
  proyecto) existe y funciona. Queda decidir *qué* debe hacer cada uno, que es
  decisión de producto: un «what-if» que compare variaciones usando la memoria
  ya existente, o un perfil artístico que resuma lo que el proyecto tiene. No
  implemento nada de eso sin tu decisión, pero **no está bloqueado por código**.
- **J12 no está bloqueado por dependencias**, pero introducir vídeo en una
  aplicación de patinaje es una decisión de producto grande (formatos, peso,
  qué se revisa). Necesita tu visto.
- **J13** sólo necesita la UI de J6, que el mapa marcaba como «en trabajo
  concurrente». Si eso sigue en pie, J13 sale detrás.
- **J4 y J15 están bloqueados de verdad**: D10 (modelo de datos de histórico de
  uso) y E7/E8 (IA como equipo y cuotas) no existen. No se inventa ninguno de
  los dos.

## Pendiente de actualizar

El mapa maestro debería corregir la columna de dependencias de J8, J9 y J12:
ya no dependen de F13. No lo he tocado porque es un documento de planificación
y prefiero que lo revises antes de que lo edite.
