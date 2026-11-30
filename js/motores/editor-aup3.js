/* MusicDetectStudio — proyectos de Audacity (.aup3) sin salir del navegador.
   Un .aup3 es un ZIP (formato Audacity <= 3.4) o una base de datos SQLite
   (formato Audacity 3.5+). Este módulo lee y escribe ambos formatos sin
   librerías externas.
*/
(function () {
  "use strict";

  window.MDS = window.MDS || {};
  MDS.editorAup3 = (function () {

    /* ---------------------------------------------------------------- ZIP */

    /* Detecta el tipo de fichero .aup3 por su firma:
       "SQLite format 3\0" -> Audacity 3.5+ (SQLite)
       "PK\x03\x04"         -> ZIP (Audacity <= 3.4)
       Devuelve "sqlite", "zip" o null si no reconoce el formato. */
    function firmado(v) {
      v = v instanceof Uint8Array ? v : new Uint8Array(v);
      /* «SQLite format 3\0» en ASCII. Se compara como texto para no
         depender de la posición exacta de cada byte. */
      var cab = new TextDecoder("utf-8").decode(v.subarray(0, 16));
      if (cab === "SQLite format 3\x00" || cab.indexOf("SQLite format 3") === 0) {
        return "sqlite";
      }
      if (v.length >= 4 &&
          v[0] === 0x50 && v[1] === 0x4b && v[2] === 0x03 && v[3] === 0x04) {
        return "zip";
      }
      return null;
    }

    async function leerZip(entrada) {
      var v = entrada instanceof Uint8Array ? entrada : new Uint8Array(entrada);
      var dec = function (comprimidos) {
        return new Promise(function (res, rej) {
          if (typeof DecompressionStream !== "function") { rej(new Error("sinDecompresion")); return; }
          var ds = new DecompressionStream("deflate-raw");
          var partes = [];
          var escritor = ds.writable.getWriter();
          escritor.write(comprimidos);
          escritor.close();
          var lector = ds.readable.getReader();
          (function leer() {
            lector.read().then(function (r) {
              if (r.done) {
                var total = partes.reduce(function (s, p) { return s + p.length; }, 0);
                var salida = new Uint8Array(total), pos = 0;
                partes.forEach(function (p) { salida.set(p, pos); pos += p.length; });
                res(salida);
              } else { partes.push(new Uint8Array(r.value)); leer(); }
            }, rej);
          })();
        });
      };
      var eocd = -1;
      for (var i = v.length - 22; i >= 0 && i > v.length - 66000; i--) {
        if (v[i] === 0x50 && v[i + 1] === 0x4b && v[i + 2] === 0x05 && v[i + 3] === 0x06) { eocd = i; break; }
      }
      if (eocd < 0) throw new Error("no es un zip");
      var cuenta = (v[eocd + 10] | (v[eocd + 11] << 8));
      var dirCentral = (v[eocd + 16] | (v[eocd + 17] << 8) | (v[eocd + 18] << 16) | (v[eocd + 19] << 24)) >>> 0;
      if (!(v[dirCentral] === 0x50 && v[dirCentral + 1] === 0x4b)) dirCentral = eocd + 22;
      var salida = {};
      var p = dirCentral;
      for (var c = 0; c < cuenta; c++) {
        if (v[p] !== 0x50 || v[p + 1] !== 0x4b || v[p + 2] !== 0x01 || v[p + 3] !== 0x02) break;
        var nComprimido = v[p + 20] | (v[p + 21] << 8) | (v[p + 22] << 16) | (v[p + 23] << 24);
        var longitud = v[p + 28] | (v[p + 29] << 8);
        var offsetLocal = v[p + 42] | (v[p + 43] << 8) | (v[p + 44] << 16) | (v[p + 45] << 24);
        var nombre = new TextDecoder("utf-8").decode(v.subarray(p + 46, p + 46 + longitud));
        p += 46 + longitud + (v[p + 30] | (v[p + 31] << 8)) + (v[p + 32] | (v[p + 33] << 8));
        if (!nombre || nombre.charAt(nombre.length - 1) === "/") continue;
        var q = offsetLocal;
        var inicio = q + 30 + (v[q + 26] | (v[q + 27] << 8)) + (v[q + 28] | (v[q + 29] << 8));
        var datos = v.subarray(inicio, inicio + nComprimido);
        salida[nombre] = (v[p - 13] === 0x50 && v[p - 12] === 0x4b && v[p - 11] === 0x01) ? await dec(v) : new Uint8Array(datos);
      }
      return salida;
    }

    function crc32(bytes) {
      var crc = new Uint32Array(256);
      for (var n = 0; n < 256; n++) {
        var c = n;
        for (var k = 0; k < 8; k++) c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
        crc[n] = c;
      }
      var c = 0xFFFFFFFF;
      for (var i = 0; i < bytes.length; i++) c = crc[(c ^ bytes[i]) & 0xFF] ^ (c >>> 8);
      return (c ^ 0xFFFFFFFF) >>> 0;
    }

    function escribirZip(archivos) {
      var vista = new DataView(new ArrayBuffer(4));
      function u32(n) { vista.setUint32(0, n >>> 0, true); return [vista.getUint8(0), vista.getUint8(1), vista.getUint8(2), vista.getUint8(3)]; }
      function u16(n) { return [n & 255, (n >>> 8) & 255]; }
      var locales = [], dirs = [], offset = 0;
      archivos.forEach(function (a) {
        var datos = typeof a.datos === "string" ? new TextEncoder().encode(a.datos) : a.datos;
        var nb = new TextEncoder().encode(a.nombre);
        var crc = crc32(datos);
        var local = [0x50, 0x4b, 0x03, 0x04].concat(u16(20), u16(0x0800), u16(0), u16(0), u16(0),
          u32(crc), u32(datos.length), u32(datos.length), u16(nb.length), u16(0),
          Array.from(nb), Array.from(datos));
        locales.push(local);
        dirs.push([0x50, 0x4b, 0x01, 0x02].concat(u16(20), u16(20), u16(0x0800), u16(0),
          u16(0), u16(0), u32(crc), u32(datos.length), u32(datos.length), u16(nb.length),
          u16(0), u16(0), u16(0), u16(0), u32(0), u32(offset), Array.from(nb)));
        offset += local.length;
      });
      var iniDir = offset;
      dirs.forEach(function (d) { offset += d.length; });
      var eocd = [0x50, 0x4b, 0x05, 0x06].concat(u16(0), u16(0), u16(dirs.length),
        u16(dirs.length), u32(offset - iniDir), u32(iniDir), u16(0));
      var salida = new Uint8Array(offset + eocd.length);
      var pos = 0;
      locales.concat(dirs).concat([eocd]).forEach(function (bloque) {
        salida.set(bloque, pos);
        pos += bloque.length;
      });
      return salida;
    }

    /* ---------------------------------------------------------------- .au */

    function leerAu(bytes) {
      var v = bytes;
      if (v.length < 24 || v[0] !== 0x2e || v[1] !== 0x73 || v[2] !== 0x6e || v[3] !== 0x64) {
        throw new Error("no es un .au");
      }
      var be32 = function (o) { return ((v[o] << 24) | (v[o + 1] << 16) | (v[o + 2] << 8) | v[o + 3]) >>> 0; };
      var offset = be32(4) || 24;
      var codificacion = be32(12);
      var rate = be32(16);
      var canales = be32(20) || 1;
      var total = v.length - offset;
      var bytesPorMuestra = { 1: 1, 2: 1, 3: 2, 4: 3, 5: 4, 6: 4, 7: 8 }[codificacion] || 4;
      var nCuadros = Math.floor(total / (bytesPorMuestra * canales));
      var canalesOut = [];
      for (var ch = 0; ch < canales; ch++) canalesOut.push(new Float32Array(nCuadros));
      var escala = { 1: 1 / 32768, 2: 1 / 128, 3: 1 / 32768, 4: 1 / 8388608, 5: 1 / 2147483648, 6: 1 }[codificacion] || 1;
      var d = new DataView(v.buffer, v.byteOffset + offset, nCuadros * bytesPorMuestra * canales);
      for (var f = 0; f < nCuadros; f++) {
        for (var ch = 0; ch < canales; ch++) {
          var o = (f * canales + ch) * bytesPorMuestra;
          var valor = 0;
          if (codificacion === 6) valor = d.getFloat32(o, true);
          else if (codificacion === 7) valor = d.getFloat64(o, true);
          else if (codificacion === 5) valor = d.getInt32(o, true) * escala;
          else if (codificacion === 4) {
            valor = ((v[offset + o] << 16) | (v[offset + o + 1] << 8) | v[offset + o + 2]);
            if (valor & 0x800000) valor -= 0x1000000;
            valor *= escala;
          } else if (codificacion === 3) valor = d.getInt16(o, true) * escala;
          else if (codificacion === 2) valor = (d.getInt8(o) * escala);
          else if (codificacion === 1) valor = 0;
          canalesOut[ch][f] = valor;
        }
      }
      return { rate: rate, canales: canales, datos: canalesOut, cuadros: nCuadros };
    }

    function escribirAu(canalesDatos, rate) {
      var canales = canalesDatos.length;
      var cuadros = canalesDatos[0].length;
      var total = cuadros * canales * 4;
      var bytes = new Uint8Array(24 + total);
      var dv = new DataView(bytes.buffer);
      bytes.set([0x2e, 0x73, 0x6e, 0x64], 0);
      dv.setUint32(4, 24, false);
      dv.setUint32(8, total, false);
      dv.setUint32(12, 6, false);
      dv.setUint32(16, rate, false);
      dv.setUint32(20, canales, false);
      var o = 24;
      for (var f = 0; f < cuadros; f++) {
        for (var ch = 0; ch < canales; ch++) {
          dv.setFloat32(o, canalesDatos[ch][f], true);
          o += 4;
        }
      }
      return bytes;
    }

    /* ---------------------------------------------------------------- project.xml */

    var _E = String.fromCharCode(38);
    var LT = _E + "lt;", GT = _E + "gt;";
    var QUOT = _E + "quot;", APOS = _E + "apos;", AMP = _E + "amp;";
    var _numEnt = new RegExp(_E + "#(\\d+);", "g");

    function sinXml(s) {
      return String(s)
        .split(LT).join(String.fromCharCode(60))
        .split(GT).join(String.fromCharCode(62))
        .split(QUOT).join(String.fromCharCode(34))
        .split(APOS).join(String.fromCharCode(39))
        .replace(_numEnt, function (_t, n) { return String.fromCharCode(+n); })
        .split(AMP).join(_E);
    }

    function atributos(etiqueta) {
      var salida = {};
      var re = /([\w:.-]+)\s*=\s*"([^"]*)"/g, m;
      while ((m = re.exec(etiqueta))) salida[m[1]] = sinXml(m[2]);
      return salida;
    }

    function etiquetas(xml) {
      var salida = [], re = /<\s*([\w:.-]+)((?:"[^"]*"|[^>"])*?)(\/?)>|<\/\s*([\w:.-]+)\s*>/g, m;
      while ((m = re.exec(xml))) {
        if (m[4]) { salida.push({ cierre: true, nombre: m[4] }); continue; }
        if (!m[1] || m[1].charAt(0) === "?" || m[1] === "!DOCTYPE") continue;
        salida.push({ nombre: m[1], attrs: atributos(m[2] || ""), sola: m[3] === "/" });
      }
      return salida;
    }

    function escXml(s) {
      return String(s)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&apos;");
    }

    function buscarBloque(zip, nombre) {
      /* El blockfile puede ser solo el nombre del archivo o una ruta;
         comparamos por el último componente de la ruta. */
      var nombreLimpio = nombre.split("/").pop();
      for (var k in zip) {
        if (!Object.prototype.hasOwnProperty.call(zip, k)) continue;
        if (k.split("/").pop() === nombreLimpio) return zip[k];
      }
      return null;
    }

    async function leerProyecto(entrada) {
      var zip = await leerZip(entrada);
      var rutaXml = null;
      for (var k in zip) {
        if (!Object.prototype.hasOwnProperty.call(zip, k)) continue;
        if (k.split("/").pop() === "project.xml") { rutaXml = k; break; }
      }
      if (!rutaXml) throw new Error("no encuentro project.xml dentro del .aup3");
      var xml = new TextDecoder("utf-8").decode(zip[rutaXml]);
      var ets = etiquetas(xml);

      var pistas = [], pista = null, clip = null, sec = null;
      for (var i = 0; i < ets.length; i++) {
        var e = ets[i];
        if (e.cierre) {
          if (e.nombre === "wavetrack") { if (pista) { pistas.push(pista); pista = null; } }
          else if (e.nombre === "waveclip") { if (pista && clip) { pista.clips.push(clip); clip = null; } }
          else if (e.nombre === "sequence") { sec = null; }
          continue;
        }
        switch (e.nombre) {
          case "wavetrack":
            if (pista) { pistas.push(pista); pista = null; }
            pista = {
              nombre: e.attrs.name || ("Pista " + (pistas.length + 1)),
              canales: Math.max(1, parseInt(e.attrs.channels, 10) || 1),
              rate: Math.max(8000, parseInt(e.attrs.rate, 10) || 44100),
              ganancia: parseFloat(e.attrs.gain) || 1,
              pan: parseFloat(e.attrs.pan) || 0,
              muda: parseInt(e.attrs.muted, 10) === 1,
              solo: parseInt(e.attrs.solo, 10) === 1,
              clips: []
            };
            clip = null; sec = null; break;
          case "waveclip":
            clip = {
              nombre: e.attrs.name || "",
              inicioMuestra: parseInt(e.attrs.offset, 10) || 0,
              trimI: parseFloat(e.attrs.trimLeft) || 0,
              trimD: parseFloat(e.attrs.trimRight) || 0,
              muestras: 0, canales: null, rate: 44100, puntosEnv: []
            };
            break;
          case "sequence":
            sec = { max: parseInt(e.attrs.maxsamples, 10) || 4194304, numsamples: parseInt(e.attrs.numsamples, 10) || 0, bloques: [] };
            if (clip) clip.sec = sec;
            break;
          case "waveblock":
            if (sec) {
              sec.bloques.push({
                start: parseInt(e.attrs.start, 10) || 0,
                blockfile: e.attrs.blockfile || "",
                numsamples: parseInt(e.attrs.numsamples, 10) || 0
              });
            }
            break;
          case "controlPoint":
            if (clip) clip.puntosEnv.push({ t: parseFloat(e.attrs.t) || 0, val: parseFloat(e.attrs.val) });
            break;
          case "envelope":
            break;
        }
      }
      if (pista) pistas.push(pista);
      if (!pistas.length) throw new Error("el proyecto no tiene pistas");

      for (var t = 0; t < pistas.length; t++) {
        var pa = pistas[t];
        for (var ci = 0; ci < pa.clips.length; ci++) {
          var c = pa.clips[ci];
          var canales = null, rate = pa.rate;
          var trozos = [];
          var bloques = (c.sec && c.sec.bloques) || [];
          for (var bi = 0; bi < bloques.length; bi++) {
            var bytes = buscarBloque(zip, bloques[bi].blockfile);
            if (!bytes) continue;
            try { trozos.push(leerAu(bytes)); } catch (e) { }
          }
          trozos.forEach(function(t2) {
            if (!canales) { canales = t2.datos.map(function () { return []; }); rate = t2.rate; }
            t2.datos.forEach(function(d, ix) { if (canales[ix]) canales[ix] = canales[ix].concat(Array.prototype.slice.call(d)); });
          });
          if (!canales) canales = [new Float32Array(0)];
          var salida = canales.map(function(arr) { return new Float32Array(arr); });
          var ini = Math.max(0, Math.round(c.trimI || 0));
          var fin = salida[0].length - Math.max(0, Math.round(c.trimD || 0));
          if (fin < ini) fin = ini;
          if (ini > 0 || fin < salida[0].length) {
            salida = salida.map(function(d) { return d.subarray(ini, fin); });
          }
          delete c.sec;
          c.canales = salida; c.rate = rate; c.muestras = salida[0].length;
          c.inicio = Math.max(0, (c.inicioMuestra || 0) / (rate || 44100));
          var p = (c.puntosEnv || []).filter(function(pt) { return isFinite(pt.val); });
          var i2, pri = -1, ult = -1;
          if (p.length >= 2 && p[0].val <= 0.001) {
            for (i2 = 1; i2 < p.length; i2++) {
              if (p[i2].val >= 0.999) { pri = i2; break; }
            }
            if (pri > 0) c.fundidoE = Math.max(0, p[pri].t - p[0].t);
          }
          if (p.length >= 2 && p[p.length - 1].val <= 0.001) {
            for (i2 = p.length - 2; i2 >= 0; i2--) {
              if (p[i2].val >= 0.999) { ult = i2; break; }
            }
            if (ult >= 0) c.fundidoS = Math.max(0, p[p.length - 1].t - p[ult].t);
          }
          delete c.puntosEnv;
        }
      }

      return {
        nombre: (rutaXml.split("/").filter(Boolean)[0] || "proyecto"),
        rate: pistas[0].rate,
        pistas: pistas
      };
    }

    function escribirProyecto(comp, audios, nombreBase) {
      var nombre = (nombreBase || (comp && comp.nombre) || "proyecto")
        .replace(/[^a-zA-Z0-9 _-]/g, "").trim().replace(/\s+/g, "_") || "proyecto";
      var archivos = [];
      var pistas = (comp && comp.pistas) || [];
      var pistasXml = [];
      var bloque = 0;
      var rateProyecto = 44100;
      pistas.forEach(function (p) {
        var canales = 1, rate = 44100;
        (p.clips || []).forEach(function (c) {
          var a = audios[c.audioId];
          if (a && a.buffer) {
            rate = a.buffer.sampleRate;
            canales = Math.max(canales, a.buffer.numberOfChannels);
          }
        });
        var clipsXml = [];
        (p.clips || []).forEach(function (clip) {
          var a = audios[clip.audioId];
          if (!a || !a.buffer) return;
          var buffer = a.buffer;
          var desde = Math.floor(clip.inicio * buffer.sampleRate);
          var largo = Math.floor(clip.duracion * buffer.sampleRate);
          if (desde < 0) desde = 0;
          if (largo <= 0 || desde >= buffer.length) return;
          if (desde + largo > buffer.length) largo = buffer.length - desde;
          var canalesDatos = [];
          for (var ch = 0; ch < buffer.numberOfChannels; ch++) {
            canalesDatos.push(buffer.getChannelData(ch).subarray(desde, desde + largo));
          }
          if (!canalesDatos.length) return;
          var min = 1, max = -1, suma = 0;
          for (var ch2 = 0; ch2 < canalesDatos.length; ch2++) {
            var dd = canalesDatos[ch2];
            for (var si = 0; si < dd.length; si++) {
              var v = dd[si];
              if (v < min) min = v;
              if (v > max) max = v;
              suma += v * v;
            }
          }
          var rms = Math.sqrt(suma / Math.max(1, canalesDatos.length * canalesDatos[0].length));
          var nombreBloque = "e" + String(1000000 + bloque).slice(-7) + ".au";
          bloque++;
          var offsetMuestras = Math.max(0, Math.round(clip.inicio * buffer.sampleRate));
          rateProyecto = buffer.sampleRate;
          var puntos = [];
          var durSeg = canalesDatos[0].length / buffer.sampleRate;
          var fE = Math.max(0, +clip.fundidoE || 0);
          var fS = Math.max(0, +clip.fundidoS || 0);
          if (fE > 0 && fE < durSeg) {
            puntos.push('<controlPoint t="0" val="0"/>');
            puntos.push('<controlPoint t="' + fE.toFixed(4) + '" val="1"/>');
          }
          if (fS > 0 && fS < durSeg) {
            puntos.push('<controlPoint t="' + Math.max(0, durSeg - fS).toFixed(4) + '" val="1"/>');
            puntos.push('<controlPoint t="' + durSeg.toFixed(4) + '" val="0"/>');
          }
          archivos.push({ nombre: nombre + "/" + nombre + "_data/e00/d00/" + nombreBloque,
                          datos: escribirAu(canalesDatos, buffer.sampleRate) });
          clipsXml.push(
            '<waveclip offset="' + offsetMuestras + '" trimLeft="0" trimRight="0" name="' +
            escXml(clip.nombre || p.nombre) + '" colorindex="0">' +
            '<sequence maxsamples="4194304" sampleformat="262144" ' +
            'effectivesampleformat="262144" numsamples="' + canalesDatos[0].length + '">' +
            '<waveblock start="0" blockfile="' + nombre +
            '_data/e00/d00/' + nombreBloque + '" min="' + min.toFixed(4) +
            '" max="' + max.toFixed(4) + '" rms="' + rms.toFixed(4) +
            '" numsamples="' + canalesDatos[0].length + '"/>' +
            '</sequence><envelope scalemin="0" scalemax="1" npoints="' +
            (puntos.length / 2) + '">' + puntos.join("") + '</envelope></waveclip>');
        });
        pistasXml.push(
          '<wavetrack name="' + escXml(p.nombre) + '" channels="' + canales +
          '" rate="' + rate + '" gain="' + (p.volumen || 1) + '" pan="' + (p.pan || 0) +
          '" muted="' + (p.silencio ? 1 : 0) + '" solo="' + (p.solo ? 1 : 0) +
          '" linked="0" sampleformat="262144" colorindex="0">' +
          clipsXml.join("") + '</wavetrack>');
      });
      var etiquetas = (comp && comp.marcadores) || [];
      var etiquetasXml = etiquetas.map(function (m) {
        var t = Math.max(0, +m.t || 0);
        return '<label t="' + t.toFixed(4) + '" t1="' + t.toFixed(4) +
               '" title="' + escXml(m.etiqueta || "") + '"/>';
      }).join("");
      if (etiquetasXml) {
        etiquetasXml = '<labeltrack name="Marcadores" numlabels="' +
          etiquetas.length + '" iscollapsed="0">' + etiquetasXml + '</labeltrack>';
      }
      archivos.push({
        nombre: nombre + "/project.xml",
        datos: '<?xml version="1.0" encoding="UTF-8"?>\n' +
          '<!DOCTYPE project PUBLIC "-//audacityproject-1.0//DTD Audacity Project File Format 1.0//EN" "http://audacity.sourceforge.net/xml/audacityproject-1.0.dtd">\n' +
          '<project xmlns="http://audacity.sourceforge.net/xml/" ' +
          'version="3.5.2" audacityversion="3.5.2" sel0="0" sel1="0" ' +
          'rate="' + rateProyecto + '" pos="0">' +
          '<import/>' + pistasXml.join("") + etiquetasXml + '</project>'
      });
      return escribirZip(archivos);
    }

    async function leerProyectoSqlite(entrada) {
      var v = entrada instanceof Uint8Array ? entrada : new Uint8Array(entrada);
      if (!window.MDS || !MDS.aup3Sqlite || typeof MDS.aup3Sqlite.leerDb !== "function") {
        throw new Error("falta el lector SQLite (aup3-sqlite.js)");
      }
      /* El .aup3 de Audacity 3.5+ es una base de datos SQLite. El XML del
         proyecto está en la columna `doc` de la tabla `project`, en el
         formato binario de Audacity (no es texto: lo reconstruye
         `MDS.aup3Sqlite.decodificarDoc`). Los trozos de audio están en la
         tabla `sampleblocks`: cada fila es un bloque y su ÚLTIMA columna
         (`samples`) guarda el `.au`. Los `waveblock` del XML apuntan a esos
         bloques por `blockid`, que es el rowid de la fila. */
      var db = MDS.aup3Sqlite.leerDb(v);
      var filasProy = (db.tablas && db.tablas.project) || [];
      if (!filasProy.length) throw new Error("el .aup3 no tiene proyecto");
      var cols = filasProy[0].cols;
      var dicc = cols[1], doc = cols[2];
      if (!dicc || !doc) throw new Error("el proyecto no trae su descripción");
      var xml = MDS.aup3Sqlite.decodificarDoc(doc, dicc);
      if (xml.indexOf("<project") < 0) throw new Error("no se pudo reconstruir el proyecto");

      /* Mapa blockid (rowid) -> muestras .au (última columna de la fila). */
      var porBloque = {};
      ((db.tablas && db.tablas.sampleblocks) || []).forEach(function (fila) {
        var cc = fila.cols || [];
        porBloque[fila.rowid] = cc[cc.length - 1];
      });

      var ets = etiquetas(xml);

      var pistas = [], pista = null, clip = null, sec = null;
      for (var i = 0; i < ets.length; i++) {
        var e = ets[i];
        if (e.cierre) {
          if (e.nombre === "wavetrack") { if (pista) { pistas.push(pista); pista = null; } }
          else if (e.nombre === "waveclip") { if (pista && clip) { pista.clips.push(clip); clip = null; } }
          else if (e.nombre === "sequence") { sec = null; }
          continue;
        }
        switch (e.nombre) {
          case "wavetrack":
            if (pista) { pistas.push(pista); pista = null; }
            pista = {
              nombre: e.attrs.name || ("Pista " + (pistas.length + 1)),
              canales: Math.max(1, parseInt(e.attrs.channels, 10) || 1),
              rate: Math.max(8000, parseInt(e.attrs.rate, 10) || 44100),
              ganancia: parseFloat(e.attrs.gain) || 1,
              pan: parseFloat(e.attrs.pan) || 0,
              muda: parseInt(e.attrs.muted, 10) === 1 || parseInt(e.attrs.mute, 10) === 1,
              solo: parseInt(e.attrs.solo, 10) === 1,
              canal: parseInt(e.attrs.channel, 10) || 0,
              linked: parseInt(e.attrs.linked, 10) || 0,
              clips: []
            };
            clip = null; sec = null; break;
          case "waveclip":
            clip = {
              nombre: e.attrs.name || "",
              inicioMuestra: parseInt(e.attrs.offset, 10) || 0,
              trimI: parseFloat(e.attrs.trimLeft) || 0,
              trimD: parseFloat(e.attrs.trimRight) || 0,
              muestras: 0, canales: null, rate: 44100, puntosEnv: []
            };
            break;
          case "sequence":
            sec = { max: parseInt(e.attrs.maxsamples, 10) || 4194304, numsamples: parseInt(e.attrs.numsamples, 10) || 0, bloques: [] };
            if (clip) clip.sec = sec;
            break;
          case "waveblock":
            if (sec) {
              sec.bloques.push({
                start: parseInt(e.attrs.start, 10) || 0,
                blockid: parseInt(e.attrs.blockid, 10) || 0,
                blockfile: e.attrs.blockfile || "",
                numsamples: parseInt(e.attrs.numsamples, 10) || 0
              });
            }
            break;
          case "controlPoint":
            if (clip) clip.puntosEnv.push({ t: parseFloat(e.attrs.t) || 0, val: parseFloat(e.attrs.val) });
            break;
          case "envelope":
            break;
        }
      }
      if (pista) pistas.push(pista);
      if (!pistas.length) throw new Error("el proyecto no tiene pistas");

      for (var t = 0; t < pistas.length; t++) {
        var pa = pistas[t];
        for (var ci = 0; ci < pa.clips.length; ci++) {
          var c = pa.clips[ci];
          var canales = null, rate = pa.rate;
          var trozos = [];
          var bloques = (c.sec && c.sec.bloques) || [];
          /* Los bloques de Audacity 3.5 (SQLite) son float32 little-endian CRUDO,
             un canal por bloque (no llevan cabecera .au como el formato ZIP
             antiguo). Se concatenan y se leen como float32. */
          var total = 0;
          for (var bi = 0; bi < bloques.length; bi++) {
            var bytes = porBloque[bloques[bi].blockid || 0];
            if (bytes && bytes.length) total += bytes.length;
          }
          var uno = new Uint8Array(total), off = 0;
          for (var bj = 0; bj < bloques.length; bj++) {
            var bb = porBloque[bloques[bj].blockid || 0];
            if (bb && bb.length) { uno.set(bb, off); off += bb.length; }
          }
          var canalData = new Float32Array(Math.floor(uno.length / 4));
          var dvv = new DataView(uno.buffer, uno.byteOffset, uno.byteLength);
          for (var sm = 0; sm < canalData.length; sm++) canalData[sm] = dvv.getFloat32(sm * 4, true);
          canales = [canalData];
          rate = pa.rate;
          var salida = canales.map(function (arr) { return new Float32Array(arr); });
          var ini = Math.max(0, Math.round(c.trimI || 0));
          var fin = salida[0].length - Math.max(0, Math.round(c.trimD || 0));
          if (fin < ini) fin = ini;
          if (ini > 0 || fin < salida[0].length) {
            salida = salida.map(function (d) { return d.subarray(ini, fin); });
          }
          delete c.sec;
          c.canales = salida; c.rate = rate; c.muestras = salida[0].length;
          c.inicio = Math.max(0, (c.inicioMuestra || 0) / (rate || 44100));
          var p = (c.puntosEnv || []).filter(function (pt) { return isFinite(pt.val); });
          var i2, pri = -1, ult = -1;
          if (p.length >= 2 && p[0].val <= 0.001) {
            for (i2 = 1; i2 < p.length; i2++) { if (p[i2].val >= 0.999) { pri = i2; break; } }
            if (pri > 0) c.fundidoE = Math.max(0, p[pri].t - p[0].t);
          }
          if (p.length >= 2 && p[p.length - 1].val <= 0.001) {
            for (i2 = p.length - 2; i2 >= 0; i2--) { if (p[i2].val >= 0.999) { ult = i2; break; } }
            if (ult >= 0) c.fundidoS = Math.max(0, p[p.length - 1].t - p[ult].t);
          }
          delete c.puntosEnv;
        }
      }

      /* Unir los pares estéreo: Audacity guarda cada canal como una pista
         suelta (channel 0 y channel 1). Juntamos cada par en una sola pista
         de dos canales para que la música entre en estéreo, no partida. */
      var estéreo = [];
      var k = 0;
      while (k < pistas.length) {
        var a = pistas[k], b = pistas[k + 1];
        if (b && a.canal === 0 && b.canal === 1) {
          a.canales = 2;
          var n = Math.max(a.clips.length, b.clips.length);
          for (var m = 0; m < n; m++) {
            var ca = a.clips[m], cb = b.clips[m];
            if (ca && cb && ca.canales && cb.canales && ca.canales[0] && cb.canales[0]) {
              var menor = Math.min(ca.canales[0].length, cb.canales[0].length);
              ca.canales = [ca.canales[0].subarray(0, menor), cb.canales[0].subarray(0, menor)];
              ca.muestras = menor;
            }
          }
          k += 2;
        } else {
          a.canales = 1;
          k += 1;
        }
        estéreo.push(a);
      }
      pistas = estéreo;

      return {
        nombre: (cols[2] ? "proyecto" : "proyecto"),
        rate: pistas[0].rate,
        pistas: pistas
      };
    }

    /* ---------------------------------------------------------- .aup3 (ZIP) - ya definido arriba */

    return {
      leerProyecto: leerProyecto,
      escribirProyecto: escribirProyecto,
      leerProyectoSqlite: leerProyectoSqlite,
      escribirProyectoSqlite: function() {
        throw new Error("exportar .aup3 (SQLite) no implementado todavía");
      },
      leerAu: leerAu,
      escribirAu: escribirAu,
      firmado: firmado
    };
  })();
})(typeof window !== "undefined" ? window : globalThis);