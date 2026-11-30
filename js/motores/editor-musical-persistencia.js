/* MusicDetectStudio — PERSISTENCIA y EXPORTACIÓN del editor musical.
 *
 * Se guardan dos cosas separadas, y a propósito:
 *
 *   - Los METADATOS de la composición (pistas, clips, fundidos, volúmenes…)
 *     en `localStorage`, que es texto pequeño y se lende de inmediato.
 *   - El AUDIO, como PCM plano, en IndexedDB, que es la que ya usa el
 *     proyecto para los temas y está hecha para binarios grandes.
 *
 * Antes el MP3 entero iba en base64 DENTRO de `localStorage`: con dos o tres
 * canciones reventaba la cuota de unos 5 MB y la sesión se perdía. Aquí el
 * audio va aparte, y una sesión concreta se puede borrar de una vez.
 */
(function (raiz) {
  "use strict";

  var EM = raiz.MDS = raiz.MDS || {};
  var M = EM.modelo;

  var PREFIJO_META = "mds_editor_musical_";
  var PREFIJO_AUDIO = "em:";
  var VERSION = 1;

  var Pers = {

    claveMeta: function (id) { return PREFIJO_META + encodeURIComponent(id); },
    claveAudio: function (id) { return PREFIJO_AUDIO + id; },

    /* ---------- Audio a bytes y de bytes ---------- */

    /* AudioBuffer -> {bytes, canales, sr}. PCM plano entrelazado.
     *
     * Se guarda PCM y no el MP3 original porque reconstruir un AudioBuffer a
     * partir de muestras no necesita ningún códec. Intentar `decodeAudioData`
     * sobre muestras crudas falla: eso espera MP3 o WAV. */
    audioADatos: function (buffer) {
      if (!buffer || !buffer.length || !buffer.numberOfChannels) {
        return Promise.reject(new Error(T("per.audioVacio", "el audio está vacío")));
      }
      var canales = buffer.numberOfChannels;
      var largo = buffer.length;
      var plano = new Float32Array(largo * canales);
      for (var c = 0; c < canales; c++) plano.set(buffer.getChannelData(c), c * largo);
      return Promise.resolve({ bytes: plano.buffer, canales: canales, sr: buffer.sampleRate });
    },

    /* {bytes, canales, sr} -> AudioBuffer. */
    datosAAudio: function (datos) {
      if (!datos || !datos.bytes || !datos.bytes.byteLength) {
        return Promise.reject(new Error(T("per.guardadoVacio", "el audio guardado está vacío")));
      }
      var motor = EM.motor;
      motor.init();
      var canales = datos.canales || 1;
      var sr = datos.sr || motor.ctx.sampleRate;
      var n = Math.floor(datos.bytes.byteLength / (4 * canales));
      if (!n) return Promise.reject(new Error(T("per.guardadoVacio", "el audio guardado está vacío")));
      var buf = motor.ctx.createBuffer(canales, n, sr);
      var plano = new Float32Array(datos.bytes);
      for (var c = 0; c < canales; c++) {
        var d = buf.getChannelData(c);
        for (var i = 0; i < n; i++) d[i] = plano[i * canales + c];
      }
      return Promise.resolve(buf);
    },

    /* ---------- Guardar / cargar ---------- */

    /* Guarda la composición. `audios` es {id: {id, nombre, origen, buffer}}.
     * Devuelve {meta, audio, errores}. */
    guardar: function (comp, audios) {
      var self = this;
      var salida = { meta: false, audio: 0, errores: [] };
      if (!comp) return Promise.resolve(salida);

      var datos = {
        version: VERSION,
        id: comp.id,
        nombre: comp.nombre,
        bpm: (typeof comp.bpm === "number") ? comp.bpm : 120,
        bpmConfirmado: !!comp.bpmConfirmado,
        compas: comp.compas ? { numerador: comp.compas.numerador, denominador: comp.compas.denominador } : { numerador: 4, denominador: 4 },
        marcadores: (comp.marcadores || []).map(function (m) { return { id: m.id, t: m.t, etiqueta: m.etiqueta, tipo: m.tipo }; }),
        pistas: (comp.pistas || []).map(function (p) {
          return {
            id: p.id, nombre: p.nombre, audioId: p.audioId,
            volumen: p.volumen, pan: p.pan, silencio: p.silencio,
            solo: p.solo, altura: p.altura,
            automatizacion: (p.automatizacion || []).map(function (a) {
              return { t: a.t, g: a.g }; }),
            clips: (p.clips || []).map(function (c) {
              return {
                id: c.id, audioId: c.audioId, inicio: c.inicio,
                duracion: c.duracion, posicion: c.posicion,
                fundidoE: c.fundidoE, fundidoS: c.fundidoS,
                volumen: c.volumen, velocidad: c.velocidad,
                envolvente: (c.envolvente || []).map(function (e) {
                  return { t: e.t, g: e.g }; }),
                silenciado: !!c.silenciado
              };
            })
          };
        }),
        /* Los metadatos de audio salen de DOS sitios: de lo que hay AHORA
         * en el editor (segundo parámetro, con su audio) y de lo que la
         * sesión YA traía en `comp.audios`. Lo segundo no sobra: ahí están
         * los audios FALTANTES (con nombre y origen). Antes solo se miraba
         * el segundo parámetro, así que re-guardar una sesión incompleta
         * borraba el nombre de lo que faltaba y la próxima apertura dejaba
         * de avisar (el fallo quedó demostrado por la prueba antes de
         * corregirlo). */
        audios: (function () {
          var porId = {};
          Object.keys(comp.audios || {}).forEach(function (k) {
            var a = comp.audios[k];
            if (a) porId[k] = { id: a.id || k, nombre: a.nombre, origen: a.origen || null };
          });
          Object.keys(audios || {}).forEach(function (k) {
            var a = audios[k];
            if (a) porId[k] = { id: a.id || k, nombre: a.nombre, origen: a.origen || null };
          });
          return Object.keys(porId).map(function (k) { return porId[k]; });
        })()
      };
      try {
        raiz.localStorage.setItem(this.claveMeta(comp.id), JSON.stringify(datos));
        salida.meta = true;
      } catch (e) {
        salida.errores.push("metadatos: " + (e && e.message ? e.message : e));
      }

      var pendientes = [];
      Object.keys(audios || {}).forEach(function (k) {
        var a = audios[k];
        if (a && a.buffer && a.buffer.length) {
          pendientes.push(self.audioADatos(a.buffer).then(function (d) {
            return { id: a.id, datos: d };
          }));
        }
      });
      if (!pendientes.length) return Promise.resolve(salida);

      return Promise.all(pendientes).then(function (lista) {
        var porId = {};
        lista.forEach(function (x) { porId[x.id] = x.datos; });
        var almacen = self._almacen();
        if (!almacen) {
          salida.errores.push(T("per.sinIdb", "audio: IndexedDB no disponible"));
          return salida;
        }
        return almacen.guardar(self.claveAudio(comp.id), porId).then(function () {
          salida.audio = lista.length;
          return salida;
        }).catch(function (e) {
          salida.errores.push("audio: " + (e && e.message ? e.message : e));
          return salida;
        });
      });
    },

    /* Carga la composición. Devuelve {comp, audios, fallos:[ids de audio]}.
     * `audios` trae buffer ya decodificado; si alguno no está, queda anotado
     * en `fallos` para que el interfaz lo diga en vez de fingir. */
    cargar: function (id) {
      var self = this;
      var bruto = null;
      try { bruto = raiz.localStorage.getItem(this.claveMeta(id)); }
      catch (e) { return Promise.reject(e); }
      if (!bruto) return Promise.reject(new Error(T("per.noComp", "no existe esa composición")));

      var datos;
      try { datos = JSON.parse(bruto); }
      catch (e) { return Promise.reject(new Error(T("per.danyada", "la composición guardada está dañada"))); }

      var comp = M.nuevaComposicion(datos.id || id, datos.nombre);
      comp.bpm = (typeof datos.bpm === "number") ? datos.bpm : 120;
      comp.bpmConfirmado = !!datos.bpmConfirmado;
      comp.compas = datos.compas ? { numerador: datos.compas.numerador, denominador: datos.compas.denominador } : { numerador: 4, denominador: 4 };
      comp.marcadores = (datos.marcadores || []).map(function (m) { return { id: m.id, t: m.t, etiqueta: m.etiqueta, tipo: m.tipo }; });
      comp.pistas = (datos.pistas || []).map(function (p) {
        var pista = M.nuevaPista(p.id, p.nombre);
        pista.audioId = p.audioId || null;
        pista.volumen = p.volumen !== undefined ? p.volumen : 1;
        pista.pan = p.pan;
        pista.silencio = p.silencio;
        pista.solo = p.solo;
        pista.altura = p.altura;
        pista.automatizacion = (p.automatizacion || []).map(function (a) {
          return { t: a.t, g: a.g }; });
        pista.clips = (p.clips || []).map(function (c) {
          return M.nuevoClip(c.id, c.audioId, c.inicio, c.duracion, c.posicion);
        }).map(function (c, i) {
          /* nuevoClip no sabe de fundidos: se ponen aquí. */
          var orig = (p.clips || [])[i] || {};
          c.fundidoE = orig.fundidoE || 0;
          c.fundidoS = orig.fundidoS || 0;
          c.volumen = orig.volumen !== undefined ? orig.volumen : 1;
          c.velocidad = orig.velocidad;
          c.envolvente = (orig.envolvente || []).map(function (e) {
            return { t: e.t, g: e.g }; });
          c.silenciado = !!orig.silenciado;
          return c;
        });
        return pista;
      });
      comp.audios = {};
      (datos.audios || []).forEach(function (a) { comp.audios[a.id] = a; });

      var almacen = this._almacen();
      if (!almacen) {
        return Promise.resolve({ comp: comp, audios: {},
          fallos: Object.keys(comp.audios) });
      }

      return almacen.obtener(this.claveAudio(id)).then(function (guardado) {
        var audios = {};
        var fallos = [];
        var ids = Object.keys(comp.audios);
        if (!guardado) {
          return { comp: comp, audios: audios, fallos: ids };
        }
        var promesas = ids.map(function (aid) {
          var d = guardado[aid];
          if (!d) { fallos.push(aid); return null; }
          return self.datosAAudio(d).then(function (buf) {
            audios[aid] = { id: aid, buffer: buf,
              nombre: (comp.audios[aid] || {}).nombre,
              origen: (comp.audios[aid] || {}).origen };
          }).catch(function () { fallos.push(aid); });
        }).filter(Boolean);
        return Promise.all(promesas).then(function () {
          return { comp: comp, audios: audios, fallos: fallos };
        });
      }).catch(function () {
        return { comp: comp, audios: {}, fallos: Object.keys(comp.audios) };
      });
    },

    /* Lista las composiciones guardadas. */
    listar: function () {
      var fuera = [];
      try {
        for (var i = 0; i < raiz.localStorage.length; i++) {
          var k = raiz.localStorage.key(i);
          if (!k || k.indexOf(PREFIJO_META) !== 0) continue;
          try {
            var d = JSON.parse(raiz.localStorage.getItem(k));
            if (d && d.id) {
              fuera.push({ id: d.id, nombre: d.nombre,
                pistas: (d.pistas || []).length });
            }
          } catch (e) { /* una entrada ilegible no debe parar el resto */ }
        }
      } catch (e) { return []; }
      return fuera;
    },

    borrar: function (id) {
      try { raiz.localStorage.removeItem(this.claveMeta(id)); } catch (e) {}
      var almacen = this._almacen();
      if (almacen) almacen.borrar(this.claveAudio(id));
    },

    /* ---------- Almacén de audio (IndexedDB del proyecto) ---------- */
    _almacen: function () {
      var proy = raiz.MDS && raiz.MDS.proyecto;
      if (proy && proy.audio &&
          typeof proy.audio.guardar === "function" &&
          typeof proy.audio.obtener === "function") {
        return proy.audio;
      }
      /* Sin proyecto activo seguimos guardando en IndexedDB local nuestro:
       * así la persistencia de audio no depende de tener abierto un proyecto. */
      if (this._fallback) return this._fallback;
      var IDB = raiz.indexedDB || raiz.webkitIndexedDB;
      if (!IDB) return null;
      var store = {
        _db: null,
        _abrir: function () {
          var self = this;
          if (self._db) return Promise.resolve(self._db);
          return new Promise(function (res, rej) {
            var req = IDB.open("mds_editor_musical_audios", 1);
            req.onupgradeneeded = function (e) {
              var db = e.target.result;
              if (!db.objectStoreNames.contains("audios")) db.createObjectStore("audios");
            };
            req.onsuccess = function (e) { self._db = e.target.result; res(self._db); };
            req.onerror = function (e) { rej(e.target.error); };
          });
        },
        guardar: function (clave, valor) {
          return this._abrir().then(function (db) {
            return new Promise(function (res, rej) {
              var tx = db.transaction("audios", "readwrite");
              tx.objectStore("audios").put(valor, clave);
              tx.oncomplete = function () { res(true); };
              tx.onerror = function (e) { rej(e.target.error); };
            });
          });
        },
        obtener: function (clave) {
          return this._abrir().then(function (db) {
            return new Promise(function (res, rej) {
              var tx = db.transaction("audios", "readonly");
              var r = tx.objectStore("audios").get(clave);
              r.onsuccess = function () { res(r.result); };
              r.onerror = function (e) { rej(e.target.error); };
            });
          });
        },
        borrar: function (clave) {
          return this._abrir().then(function (db) {
            return new Promise(function (res) {
              var tx = db.transaction("audios", "readwrite");
              tx.objectStore("audios").delete(clave);
              tx.oncomplete = function () { res(true); };
              tx.onerror = function () { res(false); };
            });
          });
        }
      };
      this._fallback = store;
      return store;
    }
  };

  /* ------------------------------------------------------------------
   * Exportación a WAV
   *
   * Escribe un WAV de 16 bits, que es lo que leen todos los reproductores.
   * Se escribe a mano en vez de usar una librería porque son 44 líneas y así
   * no se añade una dependencia.
   * ---------------------------------------------------------------- */
  function audioAWav(buffer) {
    var canales = buffer.numberOfChannels;
    var sr = buffer.sampleRate;
    var n = buffer.length;
    var bytes = n * canales * 2;
    var ab = new ArrayBuffer(44 + bytes);
    var v = new DataView(ab);
    function txt(off, s) {
      for (var i = 0; i < s.length; i++) v.setUint8(off + i, s.charCodeAt(i)); }
    txt(0, "RIFF"); v.setUint32(4, 36 + bytes, true); txt(8, "WAVE");
    txt(12, "fmt "); v.setUint32(16, 16, true); v.setUint16(20, 1, true);
    v.setUint16(22, canales, true); v.setUint32(24, sr, true);
    v.setUint32(28, sr * canales * 2, true); v.setUint16(32, canales * 2, true);
    v.setUint16(34, 16, true);
    txt(36, "data"); v.setUint32(40, bytes, true);
    var off = 44;
    for (var i = 0; i < n; i++) {
      for (var c = 0; c < canales; c++) {
        var s = buffer.getChannelData(c)[i];
        if (s > 1) s = 1; else if (s < -1) s = -1;
        v.setInt16(off, s < 0 ? s * 0x8000 : s * 0x7fff, true);
        off += 2;
      }
    }
    return new raiz.Blob([ab], { type: "audio/wav" });
  }

  EM.persistencia = Pers;
  EM.audioAWav = audioAWav;
})(typeof window !== "undefined" ? window : globalThis);
