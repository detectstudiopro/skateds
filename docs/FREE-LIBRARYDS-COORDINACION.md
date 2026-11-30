# SkateDS / LibraryDS — coordinación futura de la prueba gratuita

Fecha: 2026-10-31  
Estado: **documento de coordinación**, **sin implementación entre proyectos**  
Decisión de política: **pendiente de autorización del usuario**

---

## 1. Estado conocido

| Proyecto | Estado local conocido | Registro Free |
|---|---:|---|
| **SkateDS / MusicDetectStudio** | `v10.1.1` local; producción `v9.16.2` | `free_prueba.json` implementado en local |
| **LibraryDS** | `v2.2.0` informado por el usuario | prueba gratuita de 7 días pendiente de coordinación |

No se ha inspeccionado ni modificado LibraryDS en esta ronda.

---

## 2. Comparación técnica actual

| Aspecto | SkateDS actual | LibraryDS esperado/pendiente |
|---|---|---|
| Identidad interna | `free_<id>` aleatorio | no definido |
| Correo | obligatorio y verificado por token | pendiente |
| Inicio de prueba | `inicio_ts` en servidor | no definido |
| Caducidad | `caduca_ts = inicio_ts + dias_prueba` | no definido |
| Recuperación | correo + token; dispositivo nuevo exige reverificación | pendiente |
| Dispositivos | id aleatorio persistente, asociado a cuenta | pendiente |
| Sesiones | cookie `mds_sesión` con token y expiración | pendiente |
| Propiedad de datos | filtro por `usuario` en proyectos | pendiente |
| Almacenamiento local | `localStorage` + IndexedDB por navegador | pendiente |
| Copia en servidor | proyectos JSON por propietario, sin audio | pendiente |
| Conservación | no borra automáticamente; sin política final | pendiente |

---

## 3. Arquitecturas posibles

### Opción A — Trials independientes

Cada aplicación mantiene su propio registro Free.

Pros:

- Separación total de datos y ciclo de vida.
- No hay acoplamiento operativo entre proyectos.
- Menor riesgo al desplegar.

Contras:

- Una persona podría tener dos pruebas independientes.
- No hay visión única de abuso.

Arquitectura mínima:

```text
SkateDS    free_prueba.json
LibraryDS  free_prueba.json
```

### Opción B — Identidad compartida, trials por aplicación

Existe un registro de identidad único, pero cada aplicación mantiene su propio periodo.

Registro común mínimo:

```json
{
  "usuarios": {
    "id": {
      "email": "...",
      "email_verificado": true,
      "dispositivos": {},
      "ips": {},
      "apps": {
        "skateds": { "inicio": 0, "caduca": 0 },
        "libraryds": { "inicio": 0, "caduca": 0 }
      }
    }
  }
}
```

Pros:

- correo y dispositivo protegidos una sola vez;
- cada app conserva política propia;
- abuso compartido detectable.

Contras:

- requiere servicio de identidad común;
- alta coordinación entre aplicaciones;
- riesgo de acoplamiento.

### Opción C — Trial compartido real

Un único periodo de 7 días consume ambas aplicaciones.

Pros:

- previene dos pruebas gratuitas por persona;
- experiencia comercial simple.

Contras:

- cambio comercial importante;
- necesita autorización explícita;
- obliga a recuperar estado desde ambas apps.

---

## 4. Recomendación técnica neutral

Sin tomar la decisión comercial:

1. Mantener desacoplados los datos de aplicación.
2. Definir primero el contrato de identidad:
   - correo;
   - token de verificación;
   - token de acceso;
   - id de dispositivo;
   - señal mínima de IP;
   - eventos.
3. Elegir después si el periodo se comparte o se separa.

Contrato propuesto:

```http
POST /api/free/solicitar
{
  "email": "...",
  "dispositivo": "..."
}
```

```http
POST /api/free/verificar
{
  "token": "...",
  "dispositivo": "..."
}
```

Respuesta común:

```json
{
  "ok": true,
  "estado": "activa",
  "access_token": "...",
  "free": {
    "inicio": 0,
    "caduca": 0,
    "restante_s": 0
  }
}
```

---

## 5. Trabajo pendiente de LibraryDS

Para implementar cualquiera de las opciones:

1. Auditar su autenticación local.
2. Definir si tendrá `free_prueba.json` propio.
3. Definir recuperación entre dispositivos.
4. Definir propiedad de documentos y archivos.
5. Confirmar almacenamiento de audio.
6. Definir conservación y borrado.
7. Confirmar política compartida o independiente.

---

## 6. Prohibido hasta autorización

- Modificar LibraryDS.
- Copiar datos o credenciales entre proyectos.
- Implementar una política compartida.
- Desplegar cambios de SkateDS relacionados con coordinación.

---

## 7. Estado actual

SkateDS queda listo para cualquiera de las tres arquitecturas porque:

- tiene identidad por correo;
- tiene token de verificación;
- tiene token de acceso;
- tiene fechas controladas por servidor;
- tiene propiedad de datos por sesión.

Falta que LibraryDS defina su arquitectura Free para elegir la integración segura.
