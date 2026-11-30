/* MusicDetectStudio — lector de ficheros SQLite para proyectos .aup3.
 *
 * Audacity 3.5 en adelante guarda los proyectos `.aup3` en una base de datos
 * SQLite en vez de un ZIP. Sin este módulo, esos proyectos no se pueden abrir.
 *
 * No se usa ninguna librería: el formato de fichero de SQLite está documentado
 * y para LEER bastan unas 200 líneas (cabecera, árboles B, registros y páginas
 * de desborde). No se implementa la escritura.
 *
 * Cómo se lee:
 *   1. La cabecera da el tamaño de página.
 *   2. La página 1 es `sqlite_master`: dice qué tablas hay y en qué página
 *      empieza cada una.
 *   3. Cada tabla es un árbol B: páginas hoja (tipo 13) con las filas, y
 *      páginas interiores (tipo 5) que apuntan a otras.
 *   4. Una fila es un "registro": cabecera con los tipos y luego los valores.
 *      Si no cabe en la página, el resto va en páginas de desborde.
 *
 * Se devuelve {nombre: [filas]} donde cada fila es un array de valores (las
 * BLOB llegan como Uint8Array). */
(function () {
  "use strict";

  window.MDS = window.MDS || {};
  MDS.aup3Sqlite = (function () {

    /* ------------------------------------------------------------- cabecera */

    function leerCabecera(v) {
      if (v.length < 100 || v[0] !== 0x53 || v[1] !== 0x51) {
        throw new Error("no es SQLite");
      }
      var tamPagina = (v[16] << 8) | v[17];
      if (tamPagina === 1) tamPagina = 65536;
      if (!tamPagina || (tamPagina & (tamPagina - 1)) !== 0) {
        throw new Error("tamaño de página raro");
      }
      return {
        pagina: tamPagina,
        utilizable: tamPagina - v[20],          /* bytes reservados por página */
        /* Codificación del texto: 1 = UTF-8, 2 = UTF-16le, 3 = UTF-16be.
           Va en BIG-endian, que es como van todos los enteros de la
           cabecera de SQLite. */
        texto: ((v[56] << 24) | (v[57] << 16) | (v[58] << 8) | v[59]) >>> 0
      };
    }

    /* --------------------------------------------------------------- varint */

    function varint(v, i) {
      var n = 0;
      for (var k = 0; k < 8; k++) {
        if (i + k >= v.length) break;
        var b = v[i + k];
        if (k === 8) { n = (n << 8) | b; return { valor: n >>> 0, bytes: 9 }; }
        n = (n << 7) | (b & 0x7f);
        if ((b & 0x80) === 0) return { valor: n >>> 0, bytes: k + 1 };
      }
      return { valor: n >>> 0, bytes: 8 };
    }

    /* ---------------------------------------------------------------- celdas */

    /* Cuántos bytes del registro caben en la propia página; el resto se va a
       páginas de desborde. La fórmula es la del formato, no una elección. */
    function repartoLocal(largo, utilizable) {
      var maxLocal = utilizable - 35;
      if (largo <= maxLocal) return { local: largo, desborde: 0 };
      var minLocal = Math.floor(((utilizable - 12) * 32) / 255) - 23;
      var k = minLocal + ((largo - minLocal) % (utilizable - 4));
      if (k > maxLocal) k = minLocal;
      return { local: k, desborde: largo - k };
    }

    /* Lee una cadena de páginas de desborde y la une. */
    function leerDesborde(v, primera, cuantos, pag) {
      var trozos = [];
      var pagina = primera, quedan = cuantos;
      while (pagina && quedan > 0 && trozos.length < 4096) {
        var ini = (pagina - 1) * pag;
        if (ini + 4 > v.length) break;
        var siguiente = (v[ini] << 24) | (v[ini + 1] << 16) | (v[ini + 2] << 8) | v[ini + 3];
        var trozo = v.subarray(ini + 4, ini + pag);
        if (trozo.length > quedan) trozo = trozo.subarray(0, quedan);
        trozos.push(trozo);
        quedan -= trozo.length;
        pagina = siguiente;
      }
      var total = trozos.reduce(function (s, t) { return s + t.length; }, 0);
      var salida = new Uint8Array(total), pos = 0;
      trozos.forEach(function (t) { salida.set(t, pos); pos += t.length; });
      return salida;
    }

    /* Saca el contenido entero de una celda de página hoja. */
    function celdaEntera(v, i, pag, utilizable) {
      var p = varint(v, i);
      var largo = p.valor;
      var r = varint(v, i + p.bytes);
      var rowid = r.valor;
      var ini = i + p.bytes + r.bytes;
      var corte = repartoLocal(largo, utilizable);
      var trozo = v.subarray(ini, ini + corte.local);
      if (corte.desborde > 0) {
        var sigue = (v[ini + corte.local] << 24) | (v[ini + corte.local + 1] << 16) |
                    (v[ini + corte.local + 2] << 8) | v[ini + corte.local + 3];
        var resto = leerDesborde(v, sigue, corte.desborde, pag);
        var entero = new Uint8Array(largo);
        entero.set(trozo, 0);
        entero.set(resto, corte.local);
        return { rowid: rowid, registro: entero };
      }
      return { rowid: rowid, registro: new Uint8Array(trozo) };
    }

    /* ------------------------------------------------------------- registros */

    function leerRegistro(reg) {
      var h = varint(reg, 0);
      var finCabecera = h.bytes;
      var tipos = [];
      var i = finCabecera;
      while (i < h.valor) {
        var t = varint(reg, i);
        tipos.push(t.valor);
        i += t.bytes;
      }
      var valores = [];
      var pos = h.valor;
      for (var k = 0; k < tipos.length; k++) {
        var tipo = tipos[k];
        var ancho;
        if (tipo === 0) { valores.push(null); continue; }
        if (tipo === 1) ancho = 1;
        else if (tipo === 2) ancho = 2;
        else if (tipo === 3) ancho = 3;
        else if (tipo === 4) ancho = 4;
        else if (tipo === 5) ancho = 6;
        else if (tipo === 6) ancho = 8;
        else if (tipo === 7) ancho = 8;
        else if (tipo === 8) { valores.push(0); continue; }
        else if (tipo === 9) { valores.push(1); continue; }
        else if (tipo >= 12 && tipo % 2 === 0) ancho = (tipo - 12) / 2;
        else if (tipo >= 13 && tipo % 2 === 1) ancho = (tipo - 13) / 2;
        else ancho = 0;
        if (pos + ancho > reg.length) { valores.push(null); break; }
        if (tipo === 7) {
          valores.push(new DataView(reg.buffer, reg.byteOffset + pos, 8).getFloat64(0, false));
        } else if (tipo >= 12) {
          valores.push(new Uint8Array(reg.subarray(pos, pos + ancho)));
        } else {
          var n = 0, neg = false;
          for (var b = 0; b < ancho; b++) {
            var byte = reg[pos + b];
            if (b === 0 && (byte & 0x80) !== 0) neg = true;
            n = n * 256 + (byte & 0xff);
          }
          if (neg) n -= Math.pow(2, ancho * 8);
          valores.push(n);
        }
        pos += ancho;
      }
      return valores;
    }

    /* ------------------------------------------------------------ recorrido */

    /* Recorre un árbol B de tabla y devuelve sus filas.
       Cada fila es {rowid, cols}: el rowid hace falta porque las columnas
       `INTEGER PRIMARY KEY` (el `blockid` de los bloques, el `id` del
       proyecto) NO se guardan en el registro — son un alias del rowid—. */
    function recorrerTabla(v, raiz, pag, utilizable, salida, profundidad) {
      if (profundidad > 12) return salida;
      /* La página 1 lleva DELANTE los 100 bytes de la cabecera del fichero:
         su cabecera de árbol B empieza en el byte 100. Las demás, en el 0.
         OJO: los desplazamientos del índice de celdas son relativos al
         PRINCIPIO de la página (byte 0), no a la cabecera. */
      var base = (raiz - 1) * pag;
      var ini = base + (raiz === 1 ? 100 : 0);
      var tipo = v[ini];
      if (tipo === 5) {                                   /* interior */
        var nCel = (v[ini + 3] << 8) | v[ini + 4];
        for (var c = 0; c < nCel; c++) {
          var p = ini + 12 + (c * 2);
          var off = (v[p] << 8) | v[p + 1];
          var cel = base + off;
          var hijo = (v[cel] << 24) | (v[cel + 1] << 16) | (v[cel + 2] << 8) | v[cel + 3];
          recorrerTabla(v, hijo, pag, utilizable, salida, profundidad + 1);
        }
        var derecha = (v[ini + 8] << 24) | (v[ini + 9] << 16) | (v[ini + 10] << 8) | v[ini + 11];
        recorrerTabla(v, derecha, pag, utilizable, salida, profundidad + 1);
      } else if (tipo === 13) {                            /* hoja */
        var nCeldas = (v[ini + 3] << 8) | v[ini + 4];
        for (var k = 0; k < nCeldas; k++) {
          var q = ini + 8 + (k * 2);
          var o = (v[q] << 8) | v[q + 1];
          var entera = celdaEntera(v, base + o, pag, utilizable);
          salida.push({ rowid: entera.rowid, cols: leerRegistro(entera.registro) });
        }
      }
      return salida;
    }

    /* ------------------------------------------- XML binario de Audacity ---
       El campo `doc` de la tabla `project` no es XML: es el «XML binario»
       de Audacity (ProjectSerializer.cpp). Va en tres partes: el tamaño de
       carácter, un diccionario de nombres y los campos. Cada campo referencia
       los nombres por su número del diccionario, por eso el XML se puede
       reconstruir tal cual. */

    var FT_CHARSIZE = 0, FT_STARTTAG = 1, FT_ENDTAG = 2, FT_STRING = 3, FT_INT = 4,
        FT_BOOL = 5, FT_LONG = 6, FT_LONGLONG = 7, FT_SIZET = 8, FT_FLOAT = 9,
        FT_DOUBLE = 10, FT_DATA = 11, FT_RAW = 12, FT_PUSH = 13, FT_POP = 14,
        FT_NAME = 15;

    /* Texto del documento: UTF-8, UTF-16le o UTF-32le, según la cabecera. */
    function decodificarTexto(bytes, tam) {
      if (tam === 1) return new TextDecoder("utf-8").decode(bytes);
      var s = "";
      var factor = tam / 2;                        /* 1 → utf16, 2 → utf32 */
      var dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
      var n = Math.floor(bytes.byteLength / tam);
      for (var i = 0; i < n; i++) {
        var cp = (tam === 2) ? dv.getUint16(i * 2, true) : dv.getUint32(i * 4, true);
        s += String.fromCodePoint(cp);
      }
      return s;
    }

    /* Enteros en el orden NATIVO de la maquina (little-endian), no el
       big-endian del ZIP: asi los escribe ProjectSerializer. */
    function u16(v, i) { return (v[i] | (v[i + 1] << 8)) >>> 0; }
    function i32(v, i) { return (v[i] | (v[i + 1] << 8) | (v[i + 2] << 16) | (v[i + 3] << 24)) | 0; }
    function u32b(v, i) { return (v[i] | (v[i + 1] << 8) | (v[i + 2] << 16) | (v[i + 3] << 24)) >>> 0; }

    /* El diccionario: {id: nombre}. */
    function leerDiccionario(bytes) {
      var nombres = {}, i = 0;
      while (i < bytes.length) {
        var tipo = bytes[i]; i += 1;
        if (tipo === FT_CHARSIZE) { i += 1; continue; }
        if (tipo === FT_NAME) {
          var id = u16(bytes, i); i += 2;
          var largo = u16(bytes, i); i += 2;
          nombres[id] = decodificarTexto(bytes.subarray(i, i + largo), 4);
          i += largo;
        } else break;
      }
      return nombres;
    }

    /* Reconstruye el XML del proyecto a partir del campo `doc`.

       Tres detalles que si se fallan se leen números absurdos:
         · los float/double van en little-endian (los escribe la máquina);
         · los long long tambien (byte bajo primero);
         · las etiquetas hay que cerrarlas: el formato da la apertura y los
           atributos sueltos, el `>` lo pone quien reconstruye. */
    function decodificarDoc(docBytes, dictBytes) {
      var nombres = leerDiccionario(dictBytes);
      var v = docBytes;
      var out = [], i = 0;
      var pendiente = false;                 /* etiqueta abierta sin cerrar */
      function cerrarSi() { if (pendiente) { out.push(">"); pendiente = false; } }
      while (i < v.length) {
        var tipo = v[i]; i += 1;
        if (tipo === FT_RAW) {
          var l = u32b(v, i); i += 4;
          cerrarSi();
          out.push(decodificarTexto(v.subarray(i, i + l), 4));
          i += l;
        } else if (tipo === FT_STARTTAG) {
          var id = u16(v, i); i += 2;
          cerrarSi();
          out.push("<" + (nombres[id] || ("?" + id)));
          pendiente = true;
        } else if (tipo === FT_ENDTAG) {
          var idE = u16(v, i); i += 2;
          cerrarSi();
          out.push("</" + (nombres[idE] || ("?" + idE)) + ">");
        } else if (tipo === FT_STRING) {
          var id2 = u16(v, i); i += 2;
          var l2 = u32b(v, i); i += 4;
          out.push(" " + (nombres[id2] || ("?" + id2)) + '="' +
                   decodificarTexto(v.subarray(i, i + l2), 4) + '"');
          i += l2;
        } else if (tipo === FT_INT || tipo === FT_LONG || tipo === FT_SIZET) {
          var id3 = u16(v, i); i += 2;
          out.push(" " + (nombres[id3] || ("?" + id3)) + '="' + i32(v, i) + '"');
          i += 4;
        } else if (tipo === FT_LONGLONG) {
          var id4 = u16(v, i); i += 2;
          var lo = u32b(v, i), hi = u32b(v, i + 4);
          i += 8;
          out.push(" " + (nombres[id4] || ("?" + id4)) + '="' +
                   (lo + hi * 4294967296) + '"');
        } else if (tipo === FT_BOOL) {
          var id5 = u16(v, i); i += 2;
          out.push(" " + (nombres[id5] || ("?" + id5)) + '="' + (v[i] ? 1 : 0) + '"');
          i += 1;
        } else if (tipo === FT_FLOAT || tipo === FT_DOUBLE) {
          var id6 = u16(v, i); i += 2;
          var vista = new DataView(v.buffer, v.byteOffset, v.byteLength);
          var valor;
          if (tipo === FT_FLOAT) {
            valor = vista.getFloat32(i, true);
            i += 4;
          } else {
            valor = vista.getFloat64(i, true);
            i += 8;
          }
          i += 4;                                 /* cifras decimales */
          out.push(" " + (nombres[id6] || ("?" + id6)) + '="' + valor + '"');
        } else if (tipo === FT_DATA) {
          i += 4 + u32b(v, i);
        } else if (tipo === FT_PUSH || tipo === FT_POP) {
          /* sin datos: solo marcan el diccionario activo */
        } else {
          break;
        }
      }
      cerrarSi();
      return out.join("").replace(/></g, ">" + String.fromCharCode(10) + "<");
    }

    /* Lee un fichero SQLite y devuelve {tabla: [filas]}. Solo lectura; no
       soporta índices ni tablas sin filas, que es todo lo que hace falta para
       un proyecto de Audacity. */
    function leerDb(entrada) {
      var v = entrada instanceof Uint8Array ? entrada : new Uint8Array(entrada);
      var cab = leerCabecera(v);
      var porTabla = {};
      var filasMaestro = recorrerTabla(v, 1, cab.pagina, cab.utilizable, [], 0);
      for (var i = 0; i < filasMaestro.length; i++) {
        var f = filasMaestro[i].cols || [];
        /* sqlite_master: type, name, tbl_name, rootpage, sql. Los tres
           primeros son TEXTO: hay que descodificarlos antes de comparar. */
        if (f.length < 5) continue;
        var tipo = textoDecodificar(f[0], cab.texto);
        var nombre = textoDecodificar(f[1], cab.texto);
        var raiz = f[3];
        if (tipo !== "table" || !nombre || !raiz) continue;
        porTabla[nombre] = recorrerTabla(v, raiz, cab.pagina, cab.utilizable, [], 0);
      }
      return { texto: cab.texto, tablas: porTabla, pagina: cab.pagina };
    }

    /* Texto: UTF-8 (1), UTF-16le (2) o UTF-16be (3). */
    function textoDecodificar(bytes, codigo) {
      if (typeof bytes === "string") return bytes;
      if (codigo === 2) {
        var s = "";
        for (var i = 0; i + 1 < bytes.length; i += 2) s += String.fromCharCode(bytes[i] | (bytes[i + 1] << 8));
        return s;
      }
      if (codigo === 3) {
        var t = "";
        for (var j = 0; j + 1 < bytes.length; j += 2) t += String.fromCharCode((bytes[j] << 8) | bytes[j + 1]);
        return t;
      }
      return new TextDecoder("utf-8").decode(bytes);
    }

    return {
      leerDb: leerDb,
      decodificarDoc: decodificarDoc,
      textoDecodificar: textoDecodificar,
      leerCabecera: leerCabecera
    };
  })();
})(typeof window !== "undefined" ? window : globalThis);