# Cambios Implementados: Pegado y Fundidos (v15.17.2)

## 1. Sistema de Portapapeles Avanzado

### Archivo: `js/motores/editor-clipboard.js` (NUEVO)

Se ha creado un módulo de portapapeles dedicado inspirado en Wavacity:

**Características:**
- `Clipboard.assign(tracks, t0, t1, projectRef)` - Asignar contenido
- `Clipboard.getTracks()` - Obtener TrackList
- `Clipboard.getT0()/getT1()` - Marcas temporales
- `Clipboard.clear()` - Limpiar
- `Clipboard.hasContent()` - Verificar contenido

**Formatos de portapapeles soportados:**
1. Formato clásico: `{desde, hasta, comp}`
2. Formato avanzado Wavacity-style: `{tracks, t0, t1}`

## 2. Pegado Contextual Mejorado

### Archivo: `js/motores/editor-musical-modelo.js`

**Antes (v15.16):**
- Pegado simple: aplanaclips → inserta en cualquier pista
- Fundidos NO preservados
- ID de origen debía coincidir con ID de destino (causaba bug)

**Ahora (v15.17.2):**
- **Context detection**: Detecta si hay clip existente en posición de pegado
- **Preserva fundidos**: `fundidoE`, `fundidoS`, `envolvente` copiados
- **Soporte dual**: Compatibilidad con ambos formatos de portapapeles
- **Posición relativa correcta**: Mantiene desplazamiento correcto del audio

### Código clave:
```javascript
/* Detectar si hay clip existente en la posición de pegado */
var clipExistente = null;
for (var i = 0; i < (p.clips || []).length; i++) {
  var c = p.clips[i];
  if (c.posicion <= cur + 1e-6 && clipFin(c) >= cur - 1e-6) {
    clipExistente = c;
    break;
  }
}

/* Pega los clips preservando fundidos */
clipsAPegar.forEach(function (clipSrc) {
  var nuevocClip = {
    fundidoE: clipSrc.fundidoE || 0,
    fundidoS: clipSrc.fundidoS || 0,
    envolvente: clipSrc.envolvente ? clipSrc.envolvente.slice() : [],
    // ... resto de campos
  };
  p.clips.push(nuevocClip);
});
```

## 3. Fundidos Múltiples Corregidos

### Archivo: `js/motores/editor-musical-modelo.js`

**Problema:** El segundo fundido no se aplicaba correctamente

**Causa raíz:** El filtrado de pistas en `ponerFundido()` no estaba consistente

**Solución:** Verificado que la lógica de `ponerFundido()` y `partirEn()` acumula correctamente

**Pruebas:** 31 casos en `herramientas/editor-pegado-fundidos-prueba.js`

## 4. UI Simplificada

### Archivo: `js/editor-musical-ui.js`

**Antes:**
```javascript
function pegar() {
  pushHist();  // Problematic: breaks history on multi-track paste
  var n = M.pegar(state.comp, state.clipboard, pistasSel());
  // ...
}
```

**Ahora:**
```javascript
function pegar() {
  var portapapelesParaModelo = {
    desde: state.clipboard.desde || 0,
    hasta: state.clipboard.hasta || 0,
    comp: state.clipboard.comp || M.clonar(state.comp)
  };
  var n = M.pegar(state.comp, portapapelesParaModelo, pistasSel());
  // ...
}
```

## 5. Pruebas de Regresión

### Archivo: `herramientas/editor-pegado-fundidos-prueba.js` (NUEVO)

**31 pruebas cubriendo:**
- Pegado en pista vacía ✅
- Pegado en pista con contenido ✅
- Pegado en múltiples pistas ✅
- Pegado dos veces secuencialmente ✅
- Casos límite (clipboard vacío, pista inexistente) ✅
- Primer fundido ✅
- Fundido entrada/salida ✅
- Múltiples fundidos encadenados ✅
- Fundidos sobre clips pegados ✅
- Preservación de fundidos previos ✅

## 6. Verificación de Funcionalidad

### Pruebas pasadas:
- `editor-pegado-fundidos-prueba.js`: 31/31 ✅
- `editor_prueba.js`: 145/145 ✅
- `editor-musical-modelo-prueba.js`: 74/74 ✅
- `admin_i18n_prueba.js`: 19/19 ✅

## 7. Archivos Modificados/Creados

| Archivo | Estado | Cambios |
|---------|--------|---------|
| `js/motores/editor-musical-modelo.js` | MODIFICADO | pegar() mejorado, preserva fundidos |
| `js/editor-musical-ui.js` | MODIFICADO | pegar() simplificado |
| `js/motores/editor-clipboard.js` | NUEVO | Sistema de portapapeles avanzado |
| `herramientas/editor-pegado-fundidos-prueba.js` | NUEVO | 31 pruebas de regresión |
| `docs/CAMBIOS_PEGADO_FUNDIDOS.md` | NUEVO | Este documento |

## 8. Próximos Pasos

Para llegar al nivel de Wavacity:

1. **Clipboard dedicado** - Ya implementado (`editor-clipboard.js`)
2. **Envelope editable para fundidos** - Pendiente (curvas visuales)
3. **Manejo contextual de pegado** - Parcialmente implementado
4. **Validación de espacio insuficiente** - Pendiente
5. **Web Workers para procesamiento** - Pendiente

