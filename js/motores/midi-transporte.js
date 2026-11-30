/* MusicDetectStudio — Transporte de archivos MIDI (reproducción).
 *
 * Lo que hace: reproducir, pausar, parar, navegar y cambiar la velocidad de
 * un MIDI ya leído por MDS.mid.leerMid, con volumen/silencio/solo/instrumento
 * por pista, usando el SONIDO de MDS.midiSonido (soundfonts).
 *
 * Dos reglas heredadas de los motores que ya funcionan en esta app:
 *   · El reloj es el del AudioContext (editor-musical-motor.js:289) y NO un
 *     temporizador: el setInterval solo agrupa el trabajo de programar notas
 *     y avisar al interfaz, así que no deriva.
 *   · Programación por VENTANA ADELANTADA: en cada latido se programan las
 *     notas de los próximos ~150 ms con su instante exacto del reloj; si el
 *     navegador se atasca, lo ya programado sigue sonando clavado.
 *
 * Dependencias INYECTADAS (mismo criterio que exportacion_prueba.js): el
 * `sonido` y el `ctx` se pasan al crear, de modo que en Node se prueba con
 * un reloj falso y un banco fingido, y aquí corre con los de verdad.
 */

(function (raiz) {
  "use strict";

  var MDS = raiz.MDS = raiz.MDS || {};

  var INTERVALO = 40;      /* ms entre latidos */
  var ADELANTO = 0.15;     /* segundos de notas programadas por adelantado */
  var VEL_MIN = 0.25, VEL_MAX = 4;

  function txt(clave, reserva) {
    if (typeof T === "function") return T(clave, reserva);
    if (typeof window !== "undefined" && typeof window.T === "function") return window.T(clave, reserva);
    return reserva;
  }

  function numeroSano(v, porDefecto, min, max) {
    var n = (typeof v === "number" && isFinite(v)) ? v : porDefecto;
    if (n < min) n = min;
    if (n > max) n = max;
    return n;
  }

  /* Una instancia de transporte. Varias pueden convivir (una por pestaña):
     cada una monta su propio grafo sobre el contexto compartido. */
  function crear(sonido, opciones) {
    var o = opciones || {};

    var inst = {

      secuencia: null,
      pistas: [],          /* estado editable por pista */
      duracion: 0,
      velocidad: 1,
      reproduciendo: false,
      posicion: 0,

      /* Avisos al interfaz */
      alPosicion: null,     /* fn(pos, esFin) */
      alEstado: null,       /* fn() — cambió algo en las pistas */
      alPreparando: null,   /* fn(hecho, total) — barra de carga de sonidos */

      /* interno */
      _ctxFijo: o.ctx || null,
      _ctx: null,
      _maestro: null,
      _maestroCtx: null,
      _ganancias: [],
      _voces: [],
      _timer: null,
      _t0: 0,
      _pos0: 0,
      _programadoHasta: -1,
      _sinMuestra: {},      /* nombrePrograma -> [notas sin muestra] */
      _fallos: [],

      /* ------------------------------------------------------------ */

      /* Carga una secuencia ya leída. LANZA con motivo claro si no hay
         notas: un MIDI sin notas no es un error silencioso. */
      cargar: function (secuencia) {
        if (!secuencia || !secuencia.pistas) {
          throw new Error(txt("midi.secuenciaInvalida", "eso no es un MIDI le\u00eddo"));
        }
        var utiles = secuencia.pistas.filter(function (p) { return p.notas && p.notas.length > 0; });
        if (!utiles.length) {
          throw new Error(txt("midi.sinNotas", "el MIDI no contiene notas: no hay nada que reproducir"));
        }
        this.parar();
        this.secuencia = secuencia;
        var sonido_ = sonido;
        this.pistas = utiles.map(function (p) {
          var percusion = p.canal === 9;
          return {
            nombre: p.nombre || txt("midi.pistaSinNombre", "pista"),
            canal: p.canal,
            notas: p.notas,
            /* La percusión se resuelve al preparar (por si el banco ya
               trae batería); el resto usa su programa o piano por defecto. */
            programa: percusion ? null : (typeof p.programa === "number" ? p.programa : 0),
            sustituto: false,
            percusion: percusion,
            volumen: 1,
            silencio: false,
            solo: false
          };
        });
        var d = 0;
        utiles.forEach(function (p) {
          p.notas.forEach(function (n) { var f = n.t + n.dur; if (f > d) d = f; });
        });
        this.duracion = d;
        this.posicion = 0;
        this._sinMuestra = {};
        this._fallos = [];
        return this;
      },

      /* Prepara el sonido de TODO lo que va a sonar (carga + decodifica).
         Devuelve el resumen honesto del banco, y por pista qué notas se
         quedaron sin muestra. */
      preparar: function () {
        if (!this.secuencia) {
          return Promise.reject(new Error(txt("midi.sinCargar", "no hay ning\u00fan MIDI cargado")));
        }
        var self = this;
        var listas = [];
        var percusiones = this.pistas.filter(function (p) { return p.percusion; });

        var cadena = Promise.resolve();
        if (percusiones.length) {
          cadena = cadena.then(function () {
            return sonido.resolverPercusion().then(function (res) {
              percusiones.forEach(function (p) {
                p.programa = res.nombre;       /* "percussion" o "timpani" */
                p.sustituto = !!res.sustituto;
                p.sintetizada = !!res.sintetizada;
              });
              if (res.motivo && self.alAviso) self.alAviso(res.motivo);
            });
          });
        }
        return cadena.then(function () {
          var pedidos = self.pistas.map(function (p) {
            var unicos = {};
            p.notas.forEach(function (n) { unicos[n.nota] = true; });
            return { programa: p.programa, notas: Object.keys(unicos).map(function (k) { return +k; }) };
          });
          return sonido.preparar(pedidos, function (hecho, total) {
            if (self.alPreparando) self.alPreparando(hecho, total);
          });
        }).then(function (resumen) {
          self._sinMuestra = resumen.faltantes || {};
          self._fallos = resumen.fallos || [];
          return resumen;
        });
      },

      /* Notas de una pista sin muestra (para el aviso visual). */
      sinMuestraDe: function (indice) {
        var p = this.pistas[indice];
        if (!p) return [];
        return (this._sinMuestra[p.programa] || []).slice();
      },

      fallosDeCarga: function () { return this._fallos.slice(); },

      volumenEfectivo: function (i) {
        var haySolo = this.pistas.some(function (p) { return p.solo; });
        var p = this.pistas[i];
        if (!p || p.silencio) return 0;
        if (haySolo && !p.solo) return 0;
        return Math.max(0, numeroSano(p.volumen, 1, 0, 1.5));
      },

      /* ------------------------------------------------------------ */

      reproducir: function (desde) {
        if (!this.secuencia) {
          throw new Error(txt("midi.sinCargar", "no hay ning\u00fan MIDI cargado"));
        }
        var ctx = this._ctxFijo || (MDS.audio && MDS.audio.listo());
        if (!ctx) {
          throw new Error(txt("midi.sinWebAudio", "este navegador no tiene Web Audio"));
        }
        this._detenerInterno(false);

        var pos = numeroSano(typeof desde === "number" ? desde : this.posicion, 0, 0, this.duracion);
        if (pos >= this.duracion) pos = 0;

        if (!this._maestro || this._maestroCtx !== ctx) {
          this._maestro = ctx.createGain();
          this._maestro.connect(ctx.destination);
          this._maestroCtx = ctx;
        }
        var self = this;
        this._ganancias = this.pistas.map(function (_p, i) {
          var g = ctx.createGain();
          g.gain.value = self.volumenEfectivo(i);
          g.connect(self._maestro);
          return g;
        });

        this._ctx = ctx;
        this._pos0 = pos;
        this._t0 = ctx.currentTime;
        this._programadoHasta = pos;
        this.reproduciendo = true;

        this._latido();
        this._timer = setInterval(function () { self._latido(); }, o.intervalo || INTERVALO);
        if (this.alPosicion) this.alPosicion(pos, false);
        return true;
      },

      _latido: function () {
        if (!this.reproduciendo || !this._ctx) return;
        var self = this;
        var pos = this._pos0 + (this._ctx.currentTime - this._t0) * this.velocidad;
        this.posicion = pos;

        if (pos >= this.duracion) {
          this._detenerInterno(false);
          this.posicion = this.duracion;
          if (this.alPosicion) this.alPosicion(this.duracion, true);
          return;
        }

        var hasta = pos + ADELANTO * this.velocidad;
        this.pistas.forEach(function (p, i) {
          var vol = self.volumenEfectivo(i);
          if (vol <= 0 || !self._ganancias[i]) return;
          p.notas.forEach(function (n) {
            if (n.t < self._programadoHasta || n.t >= hasta) return;
            var cuando = self._ctx.currentTime + (n.t - pos) / self.velocidad;
            var dur = n.dur / self.velocidad;
            var fuente = sonido.tocar(p.programa, n.nota, n.vel, cuando, dur, self._ganancias[i]);
            if (fuente) self._voces.push({ fuente: fuente });
          });
        });
        this._programadoHasta = hasta;

        if (this.alPosicion) this.alPosicion(pos, false);
      },

      pausar: function () {
        if (!this.reproduciendo) return this.posicion;
        var pos = this._pos0 + (this._ctx.currentTime - this._t0) * this.velocidad;
        this._detenerInterno(false);
        this.posicion = pos;
        if (this.alPosicion) this.alPosicion(pos, false);
        return pos;
      },

      parar: function () {
        this._detenerInterno(true);
      },

      /* Para voces y temporizador. `aCero` además devuelve la posición al
         principio y desmonta el bus (los nodos se vuelven a crear al
         reproducir, así que nada queda colgando del contexto). */
      _detenerInterno: function (aCero) {
        if (this._timer) { clearInterval(this._timer); this._timer = null; }
        var self = this;
        this._voces.forEach(function (v) {
          try { if (v.fuente && v.fuente.stop) v.fuente.stop(); } catch (e) {}
          try { if (v.fuente && v.fuente.disconnect) v.fuente.disconnect(); } catch (e) {}
        });
        this._voces = [];
        this.reproduciendo = false;
        if (aCero) {
          this.posicion = 0;
          this._programadoHasta = -1;
          this._ganancias = [];
        }
        void self;
      },

      irA: function (seg) {
        var pos = numeroSano(seg, 0, 0, this.duracion);
        if (this.reproduciendo) {
          this._detenerInterno(false);
          this.posicion = pos;
          this.reproducir(pos);
        } else {
          this.posicion = pos;
          this._programadoHasta = -1;
          if (this.alPosicion) this.alPosicion(pos, false);
        }
        return pos;
      },

      setVelocidad: function (v) {
        var nueva = numeroSano(v, 1, VEL_MIN, VEL_MAX);
        if (this.reproduciendo) {
          var pos = this.posicion;
          this._detenerInterno(false);
          this.velocidad = nueva;
          this.reproducir(pos);
        } else {
          this.velocidad = nueva;
        }
        return this.velocidad;
      },

      /* Cambios de pista EN CALIENTE: la ganancia es un nodo vivo, así que
         el efecto se oye al instante sin reprogramar nada. */
      _aplicarGanancia: function (i) {
        if (this._ganancias[i] && this._ganancias[i].gain) {
          this._ganancias[i].gain.value = this.volumenEfectivo(i);
        }
        if (this.alEstado) this.alEstado();
      },

      setSilencio: function (i, valor) {
        if (this.pistas[i]) { this.pistas[i].silencio = !!valor; this._aplicarGanancia(i); }
      },
      setSolo: function (i, valor) {
        if (this.pistas[i]) { this.pistas[i].solo = !!valor; this._aplicarGanancia(i); }
      },
      setVolumen: function (i, v) {
        if (this.pistas[i]) { this.pistas[i].volumen = numeroSano(v, 1, 0, 1.5); this._aplicarGanancia(i); }
      },
      setVolumenMaestro: function (v) {
        var n = numeroSano(v, 1, 0, 1.5);
        if (this._maestro && this._maestro.gain) this._maestro.gain.value = n;
        return n;
      },

      /* Cambiar el instrumento de una pista: carga el banco nuevo, prepara
         sus notas y lo aplica. Devuelve promesa (para la barra visual). */
      setPrograma: function (i, programa) {
        var self = this;
        var p = this.pistas[i];
        if (!p) return Promise.resolve(false);
        p.programa = programa;
        p.sustituto = false;
        var unicos = {};
        p.notas.forEach(function (n) { unicos[n.nota] = true; });
        return sonido.preparar([{ programa: programa, notas: Object.keys(unicos).map(function (k) { return +k; }) }],
                               function (hecho, total) { if (self.alPreparando) self.alPreparando(hecho, total); })
          .then(function (res) {
            self._sinMuestra = res.faltantes || {};
            if (self.alEstado) self.alEstado();
            return true;
          })
          .catch(function (e) {
            if (self.alAviso) self.alAviso((e && e.message) || String(e));
            return false;
          });
      },

      avisos: function () {
        var self = this;
        return this.pistas.map(function (_p, i) { return self.sinMuestraDe(i); });
      },

      /* RENDER OFFLINE: la misma mezcla que se oye, a un AudioBuffer.
         Es la base de exportar a WAV y MP3 sin grabar los altavoces.
         Programa TODAS las notas de una vez (no hay ventana adelantada:
         el reloj del offline es determinista) y respeta mute/solo/volumen.
         Devuelve Promise<AudioBuffer>. */
      renderizar: function (alProgreso) {
        var self = this;
        if (!this.secuencia) {
          return Promise.reject(new Error(txt("midi.sinCargar", "no hay ning\u00fan MIDI cargado")));
        }
        var OfflineAC = o.fabricaOffline ||
          (raiz.OfflineAudioContext || raiz.webkitOfflineAudioContext);
        if (!OfflineAC) {
          return Promise.reject(new Error(txt("midi.sinWebAudio", "este navegador no tiene Web Audio")));
        }
        var sr = 44100;
        var dur = this.duracion + 0.6;      /* margen para la cola del último sample */
        var offline = new OfflineAC(2, Math.ceil(dur * sr), sr);

        var maestro = offline.createGain();
        maestro.connect(offline.destination);
        var ganancias = this.pistas.map(function (_p, i) {
          var g = offline.createGain();
          g.gain.value = self.volumenEfectivo(i);
          g.connect(maestro);
          return g;
        });

        /* resolución de la percusión, igual que preparar() */
        var cadena = Promise.resolve();
        var percusiones = this.pistas.filter(function (p) { return p.percusion; });
        if (percusiones.length) {
          cadena = cadena.then(function () {
            return sonido.resolverPercusion().then(function (res) {
              percusiones.forEach(function (p) { p.programa = res.nombre; p.sustituto = !!res.sustituto; p.sintetizada = !!res.sintetizada; });
            });
          });
        }

        return cadena.then(function () {
          var pedidos = self.pistas.map(function (p) {
            var unicos = {};
            p.notas.forEach(function (n) { unicos[n.nota] = true; });
            return { programa: p.programa, notas: Object.keys(unicos).map(function (k) { return +k; }) };
          });
          var total = self.pistas.reduce(function (s, p, i) {
            return s + (self.volumenEfectivo(i) > 0 ? p.notas.length : 0);
          }, 0);
          var hecho = 0;

          return sonido.preparar(pedidos, function (h, tt) {
            if (alProgreso) alProgreso(h / Math.max(1, tt), "sonidos");
          }).then(function () {
            self.pistas.forEach(function (p, i) {
              if (self.volumenEfectivo(i) <= 0) return;
              p.notas.forEach(function (n) {
                hecho++;
                if (alProgreso) alProgreso(Math.min(0.99, hecho / Math.max(1, total)), "notas");
                var fuente = sonido.tocar(p.programa, n.nota, n.vel, n.t, n.dur, ganancias[i], offline);
                if (!fuente) {
                  if (!self._sinMuestra[p.programa]) self._sinMuestra[p.programa] = [];
                  var nombreNota = MDS.midiSonido && MDS.midiSonido.nombreDeNota(n.nota);
                  if (nombreNota && self._sinMuestra[p.programa].indexOf(nombreNota) < 0) {
                    self._sinMuestra[p.programa].push(nombreNota);
                  }
                }
              });
            });
            if (alProgreso) alProgreso(1, "notas");
            return offline.startRendering();
          });
        });
      }
    };

    return inst;
  }

  MDS.midiTransporte = {
    crear: crear,
    INTERVALO: INTERVALO,
    ADELANTO: ADELANTO
  };
})(typeof window !== "undefined" ? window : globalThis);
