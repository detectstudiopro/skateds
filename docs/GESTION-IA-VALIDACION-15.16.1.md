# Validación completa de «Gestión de IA» — v15.16.1

**Fecha:** 12 nov 2026 · **Estado:** validado en local, **no desplegado**.

## 1. Versiones

| | |
|---|---|
| Versión inicial de esta validación | 15.16.0 |
| **Versión final** | **15.16.1** (un defecto corregido) |

## 2. Peticiones reales a proveedores

| Prueba | Resultado |
|---|---|
| Credencial disponible | clave de Groq ya presente en el equipo (uso autorizado para pruebas locales) |
| Alta por la ruta de administración | `POST /api/keys` → el router la devuelve **enmascarada** (`gsk_...zpvi`), nunca completa |
| Prueba real de modelo | `POST /api/models/52/test` → `{"success": true, "modelId": "openai/gpt-oss-120b", "latencyMs": 532}` |
| La misma desde el módulo de SkateDS | `flm_admin.probar_modelo` → `{"success": true, "latencyMs": 361}` |
| Catálogo que ve SkateDS | 71 proveedores con credenciales; 450 modelos, 448 activos |
| Claves en la respuesta | **0** apariciones de `gsk_` en 9.861 caracteres (sólo metadatos) |

## 3. Asignación por función (extremo a extremo)

Con un router que registra el modelo pedido:

| Prueba | Resultado |
|---|---|
| Sin asignación | pide `auto` ✓ |
| Con asignación `explicacion → gpt-oss-20b` | pide `gpt-oss-20b` ✓ |
| Cambio de asignación a `llama-3.3` | pide `llama-3.3` ✓ |
| Otra función sin asignación | sigue en `auto` (no hereda) ✓ |
| Eliminar la asignación | vuelve a `auto` ✓ |
| Escritura/lectura por `POST/GET /api/admin/flm/asignar` | ✓ (queda en `ia.flm_modelos`) |

## 4. Compatibilidad con `auto`

- Sin asignación: mismo comportamiento que antes (se pide `auto`). ✓
- Proveedor caído: el fallo llega clasificado y la app sigue funcionando. ✓
- Modelo asignado inexistente: se pide exactamente el asignado (nada inventado). ✓

## 5. Persistencia (instancia aislada, reiniciada)

| Dato | Antes | Después del reinicio |
|---|---|---|
| Proveedores con clave (Groq) | 2 (1 activa) | 2 (1 activa) ✓ |
| Modelos totales / activos | 450 / 448 | 450 / 448 ✓ |
| Prueba real tras el reinicio | success 532 ms | success 447 ms ✓ |

La instancia se reinició con su procedimiento (mismo directorio de datos,
copia de la BD y de la clave de cifrado antes de tocar nada).

## 6. Seguridad

| Comprobación | Resultado |
|---|---|
| Rutas sin sesión | redirigen al login (303) en todos los casos ✓ |
| Usuario free con sesión | no accede a la gestión ✓ |
| Claves al navegador | nunca ✓ |
| Permisos de `flm_admin.json` | 0600, **endurecido automáticamente** (defecto corregido) ✓ |
| Token de sesión del router | en memoria, caduca a la hora, no se persiste ✓ |
| Sesión de administrador | caducidad real verificada ✓ |
| Mensajes de error | sin usuario ni contraseña ✓ |

## 7. Cuatro idiomas

Las 36 claves de la sección existen y no están vacías en `dic_es`, `dic_ca`,
`dic_eu` y `dic_gl`. `roles.js` y los cuatro diccionarios pasan
`node --check`.

## 8. Defectos y soluciones

| Defecto | Solución |
|---|---|
| `flm_admin.json` podía quedar 644 | `_endurecer_permisos()`: lo corrige a 0600 al leerlo, con prueba de regresión |

## 9. Pruebas ejecutadas

- Gestión + asignación: **20** (permisos 3, admin 1, credenciales 3, claves 1,
  modelos 1, router caído 1, sin credenciales 1, asignación 5, auto 3,
  ruta de asignación 1, endurecimiento 1).
- Núcleo NucleoIA: **47** (no modificado).
- Estructura AST: 179 métodos en `Manejador`, ninguno fuera; hilo del puerto
  por argumento; sin `NameError`.

## 10. Bloqueos

- **La prueba real de proveedor quedó resuelta** con la credencial local
  disponible; no hizo falta ninguna nueva.
- Pendiente de autorización: despliegue de la 15.16.1.

## 11. Producción

SkateDS 15.15.5 y LibraryDS **HTTP 200, sin modificar**. NucleoIA y GestionIA
intactos.
