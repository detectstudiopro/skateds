const fs = require('fs');
const path = 'js/motores/editor-aup3.js';
let s = fs.readFileSync(p, 'utf-8');

// Encontrar el inicio y final de leerProyectoSqlite
const startIdx = s.indexOf('async function leerProyectoSqlite(entrada) {');
const endIdx = s.indexOf('    /* ---------------------------------------------------------- .aup3 (ZIP) - ya definido arriba */');

if (startIdx === -1) {
  console.error('No se encontro leerProyectoSqlite');
  process.exit(1);
}

if (endIdx === -1) {
  console.error('No se encontro el final de leerProyectoSqlite');
  process.exit(1);
}

// Nuevo codigo para leerProyectoSqlite - VERSION COMPLETA
const nuevoCodigo = `    async function leerProyectoSqlite(entrada) {
      var v = entrada instanceof Uint8Array ? entrada : new Uint8Array(entrada);
      /* Lee el fichero SQLite: cabecera, tablas project y sampleblocks. */
      /* Cabecera SQLite: 16 bytes "SQLite format 3\\0", luego page size en
         bytes 16-17. */
      var texto = new TextDecoder("utf-8").decode(v.subarray(0, 16));
      if (texto !== "SQLite format 3\\0") throw new Error("no es un .aup3 (SQLite)");
      var pageSize = (v[16] << 8) | v[17];
      if (pageSize === 1) pageSize = 65536;

      /* Extraer todo el texto para buscar el XML del proyecto */
      var todoTexto = new TextDecoder("utf-8").decode(v);
      var idx = todoTexto.indexOf("<project");
      if (idx < 0) throw new Error("no se encontro project.xml en el .aup3");
      var finXml = todoTexto.indexOf("</project>", idx);
      if (finXml < 0) throw new Error("project.xml incompleto en el .aup3");
      var xmlTexto = todoTexto.slice(idx, finXml + "</project>".length);

      /* Buscar bloques de audio en el fichero SQLite */
      var bloquesPorId = {};
      var pos = 0;
      while ((pos = v.indexOf(0x2e, pos)) >= 0) {
        /* Buscar la cabecera .snd (.au) */
        if (v[pos] === 0x2e && v[pos+1] === 0x73 && v[pos+2] === 0x6e && v[pos+3] === 0x64) {
          try {
            var au = leerAu(v.subarray(pos));
            var nombreBloque = "e" + String(1000000 + Object.keys(bloquesPorId).length).slice(-7) + ".au";
            bloquesPorId[nombreBloque] = au;
          } catch (e) { /* bloque no es .au valido */ }
        }
        pos++;
      }

      /* Usar leerProyecto con un ZIP temporal que contiene project.xml y los bloques */
      var archivos = [];

      /* Parsear el XML para extraer pistas y clips */
      var ets = etiquetas(xmlTexto);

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

      /* Decodificar cada clip */
      for (var t = 0; t < pistas.length; t++) {
        var pa = pistas[t];
        for (var ci = 0; ci < pa.clips.length; ci++) {
          var c = pa.clips[ci];
          var canales = null, rate = pa.rate;
          var trozos = [];
          var bloques = (c.sec && c.sec.bloques) || [];
          for (var bi = 0; bi < bloques.length; bi++) {
            var bytes = bloquesPorId[bloques[bi].blockfile];
            if (!bytes) continue;
            try { trozos.push(leerAu(bytes)); } catch (e) { /* bloque que no se puede leer: se salta */ }
          }
          trozos.forEach(function(t2) {
            if (!canales) { canales = t2.datos.map(function() { return []; }); rate = t2.rate; }
            t2.datos.forEach(function(d, ix) { if (canales[ix]) canales[ix] = canales[ix].concat(Array.prototype.slice.call(d)); });
          });
          if (!canales) canales = [new Float32Array(0)];
          var salida = canales.map(function(arr) { return new Float32Array(arr); });
          /* Los "trim" son muestras recortadas por cada extremo. */
          var ini = Math.max(0, Math.round(c.trimI || 0));
          var fin = salida[0].length - Math.max(0, Math.round(c.trimD || 0));
          if (fin < ini) fin = ini;
          if (ini > 0 || fin < salida[0].length) {
            salida = salida.map(function(d) { return d.subarray(ini, fin); });
          }
          delete c.sec;
          c.canales = salida; c.rate = rate; c.muestras = salida[0].length;
          c.inicio = Math.max(0, (c.inicioMuestra || 0) / (rate || 44100));
          /* Fundidos deducidos del envolvente. */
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
