/* MusicDetectStudio — MOTOR del editor musical.
 *
 * Convierte una composición (el modelo) en sonido, y una composición en un
 * fichero. No pinta nada: eso es del interfaz.
 *
 * Lo que se queda del motor antiguo, porque funciona y está probado:
 *   - el reloj del AudioContext como referencia (no temporizadores) para que
 *     varias pistas suenen sincronizadas;
 *   - la cadena clip -> pista -> paneo -> bus maestro -> protección -> salida.
 *
 * Lo que se cambia, porque aquí fallaba:
 *   - el crossfade automático ESCRIBÍA en los clips y se acumulaba en cada
 *     reproducción. Aquí el solapamiento se calcula y se descarta.
 *   - cada clip se arrancaba con `source.start(cuando, offset, duración)`,
 * * eso estaba bien. Se mantiene.
 *   - el render offline dejaba un temporizador vivo. Aquí se para el motor
 *     antes de devolver el contexto.
 */
(function (raiz) {
  "use strict";

  var EM = raiz.MDS = raiz.MDS || {};
  var M = EM.modelo;

  function seguros(obj) { return obj || {}; }

  var Motor = {
    ctx: null,
    _busCtx: null,
    maestro: null,
    proteccion: null,
    ganancias: {},
    paneos: {},
    fuentes: [],
    reproduciendo: false,
    posicion: 0,
    onPosicion: null,
    _timer: null,

    /* ---------- Ciclo de vida ---------- */

    init: function () {
      if (!this.ctx) {
        var AC = raiz.AudioContext || raiz.webkitAudioContext;
        this.ctx = new AC();
      }
      if (this.ctx.state === "suspended") { this.ctx.resume(); }
      this.prepararBus();
      return this.ctx;
    },

    prepararBus: function () {
      if (!this.ctx) return;
      if (this.maestro && this._busCtx === this.ctx) return;
      var self = this;
      this.maestro = this.ctx.createGain();
      this.maestro.gain.value = 1;
      this._busCtx = this.ctx;
      this.proteccion = null;
      /* Protección SUAVE, no un limitador: umbral alto para que una pista
       * sola no se vea tocada, ratio moderado para que la suma de muchas no
       * se descontrole. Si el navegador no tiene el nodo, se sigue sin él. */
      if (typeof this.ctx.createDynamicsCompressor === "function") {
        try {
          var c = this.ctx.createDynamicsCompressor();
          if (c.threshold) c.threshold.value = -1;
          if (c.knee) c.knee.value = 12;
          if (c.ratio) c.ratio.value = 4;
          if (c.attack) c.attack.value = 0.02;
          if (c.release) c.release.value = 0.25;
          this.proteccion = c;
        } catch (e) { this.proteccion = null; }
      }
      if (this.proteccion) {
        this.maestro.connect(this.proteccion);
        this.proteccion.connect(this.ctx.destination);
      } else {
        this.maestro.connect(this.ctx.destination);
      }
    },

    /* Volumen de escucha. NO se guarda en los clips: es del monitor. */
    setVolumenMonitor: function (v) {
      this.init();
      var n = (typeof v === "number" && isFinite(v)) ? v : 1;
      if (n < 0) n = 0;
      if (this.maestro && this.maestro.gain) {
        try { this.maestro.gain.setValueAtTime(n, this.ctx.currentTime); }
        catch (e) { this.maestro.gain.value = n; }
      }
      return n;
    },

    /* Volumen de una pista en caliente. */
    setVolumenPista: function (pistaId, v) {
      if (!this.ctx) this.init();
      var nodo = this.ganancias[pistaId];
      if (!nodo || !nodo.gain) return false;
      var n = (typeof v === "number" && isFinite(v)) ? v : 1;
      if (n < 0) n = 0;
      var ahora = this.ctx.currentTime;
      try {
        nodo.gain.cancelScheduledValues(ahora);
        nodo.gain.setValueAtTime(nodo.gain.value, ahora);
        nodo.gain.linearRampToValueAtTime(n, ahora + 0.05);
      } catch (e) {
        try { nodo.gain.value = n; } catch (e2) { return false; }
      }
      return true;
    },

    setPaneoPista: function (pistaId, pan) {
      if (!this.ctx) this.init();
      var nodo = this.paneos[pistaId];
      var v = (typeof pan === "number" && isFinite(pan)) ? pan : 0;
      if (v < -1) v = -1;
      if (v > 1) v = 1;
      if (!nodo) {
        if (v === 0) return true;   /* el centro es el neutro: no hace falta nodo */
        if (typeof this.ctx.createStereoPanner !== "function") return false;
        var gan = this.ganancias[pistaId];
        if (!gan) return false;
        try {
          nodo = this.ctx.createStereoPanner();
          gan.disconnect();
          gan.connect(nodo);
          nodo.connect(this.maestro);
          this.paneos[pistaId] = nodo;
        } catch (e) { return false; }
      }
      var ahora = this.ctx.currentTime;
      try {
        nodo.pan.cancelScheduledValues(ahora);
        nodo.pan.setValueAtTime(nodo.pan.value, ahora);
        nodo.pan.linearRampToValueAtTime(v, ahora + 0.05);
      } catch (e) {
        try { nodo.pan.value = v; } catch (e2) { return false; }
      }
      return true;
    },

    detener: function () {
      var self = this;
      if (this._timer) { clearInterval(this._timer); this._timer = null; }
      this.fuentes.forEach(function (f) {
        try { f.source.stop(); } catch (e) {}
        try { f.source.disconnect(); } catch (e) {}
        try { f.gain.disconnect(); } catch (e) {}
      });
      this.fuentes = [];
      Object.keys(this.ganancias).forEach(function (k) {
        try { self.ganancias[k].disconnect(); } catch (e) {}
      });
      this.ganancias = {};
      Object.keys(this.paneos).forEach(function (k) {
        try { if (self.paneos[k]) self.paneos[k].disconnect(); } catch (e) {}
      });
      this.paneos = {};
      this.reproduciendo = false;
    },

    pausar: function () {
      var pos = this.posicion;
      this.detener();
      return pos;
    },

    /* ---------- Reproducción ---------- */

    /* Le dice al modelo cómo se resuelve el «solo» y el «silencio».
     * Va aquí, y no en el interfaz, para que suene igual que se exporta. */
    volumenEfectivoPista: function (pista, haySolo) {
      if (pista.silencio) return 0;
      if (haySolo && !pista.solo) return 0;
      var v = (typeof pista.volumen === "number" && isFinite(pista.volumen)) ? pista.volumen : 1;
      return v < 0 ? 0 : v;
    },

    /* Reproduce una composición.
     *
     * `desde` y `hasta` acotan el rango: si se pasa `hasta`, la reproducción
     * TERMINA en ese instante (regla de aceptación: no suena la canción
     * entera por error). */
    reproducir: function (comp, desde, hasta, audios) {
      if (!this.ctx) this.init();
      var self = this;
      this.detener();
      if (!comp || !comp.pistas.length) return false;
      this.prepararBus();

      var posicion = (typeof desde === "number" && isFinite(desde)) ? Math.max(0, desde) : 0;
      var total = M.duracionComposicion(comp);
      if (!(total > 0)) return false;
      if (posicion >= total) posicion = 0;
      var fin = (typeof hasta === "number" && isFinite(hasta) && hasta > posicion)
        ? hasta : total;

      var haySolo = comp.pistas.some(function (p) { return p.solo; });
      var ahora = this.ctx.currentTime;
      this.posicion = posicion;
      this.inicioReproduccion = posicion;

      comp.pistas.forEach(function (pista) {
        var vol = self.volumenEfectivoPista(pista, haySolo);
        if (vol <= 0) return;
        var clips = pista.clips || [];
        if (!clips.length) return;

        /* Ganancia de pista, con automatización por pista (curva de volumen
         * editable por puntos). Se programa punto a punto con rampas lineales,
         * igual que la envolvente de los clips, para que lo exportado sea lo
         * que se oye. */
        var gain = self.ctx.createGain();
        var autoPts = (pista.automatizacion || []).slice().sort(function (a, b) {
          return (a.t || 0) - (b.t || 0);
        });
        function valorAuto(t) {
          if (!autoPts.length) return 1;
          if (t <= autoPts[0].t) return autoPts[0].g;
          if (t >= autoPts[autoPts.length - 1].t) return autoPts[autoPts.length - 1].g;
          for (var ai = 0; ai < autoPts.length - 1; ai++) {
            if (t >= autoPts[ai].t && t <= autoPts[ai + 1].t) {
              var dt = autoPts[ai + 1].t - autoPts[ai].t;
              var x = dt > 1e-9 ? (t - autoPts[ai].t) / dt : 0;
              return autoPts[ai].g + (autoPts[ai + 1].g - autoPts[ai].g) * x;
            }
          }
          return 1;
        }
        var g0 = vol * valorAuto(posicion);
        gain.gain.setValueAtTime(g0, ahora);
        autoPts.forEach(function (ap) {
          if (ap.t <= posicion + 1e-9 || ap.t >= fin - 1e-9) return;
          var gv = vol * (typeof ap.g === "number" ? ap.g : 1);
          gain.gain.linearRampToValueAtTime(gv, ahora + (ap.t - posicion));
        });
        self.ganancias[pista.id] = gain;
        if (typeof pista.pan === "number" && isFinite(pista.pan) && pista.pan !== 0
            && typeof self.ctx.createStereoPanner === "function") {
          try {
            var pn = self.ctx.createStereoPanner();
            pn.pan.setValueAtTime(Math.max(-1, Math.min(1, pista.pan)), ahora);
            gain.connect(pn);
            pn.connect(self.maestro);
            self.paneos[pista.id] = pn;
          } catch (e) { gain.connect(self.maestro); }
        } else {
          gain.connect(self.maestro);
        }

        clips.forEach(function (clip) {
          if (clip.volumen === 0 || clip.silenciado) return;
          var buf = audios && audios[clip.audioId] && audios[clip.audioId].buffer;
          if (!buf) return;
          /* El clip ya pasó, o empieza después del final: se salta. */
          if (M.clipFin(clip) <= posicion + 1e-9) return;
          if (clip.posicion >= fin - 1e-9) return;

          var retraso = clip.posicion - posicion;
          var ya = retraso < 0 ? -retraso : 0;      /* entramos por medio */
          var cuando = ahora + (retraso > 0 ? retraso : 0);

          var vel = (typeof clip.velocidad === "number" && clip.velocidad > 0)
            ? clip.velocidad : 1;
          if (vel < 1 / 16) vel = 1 / 16;
          if (vel > 4) vel = 4;

          var offset = clip.inicio + ya * vel;
          var durRestante = (clip.duracion - ya) / vel;
          /* No pasarse del final pedido. */
          var disponible = (fin - (clip.posicion + ya)) * vel;
          if (disponible < durRestante) durRestante = disponible;
          if (durRestante <= 0) return;
          if (offset < 0 || offset >= buf.duration) return;

          var source = self.ctx.createBufferSource();
          source.buffer = buf;
          try { source.playbackRate.value = vel; } catch (e) {}
          var cg = self.ctx.createGain();
          cg.gain.setValueAtTime(1, ahora);

          /* La curva de ganancia: la del clip, escalada por su volumen.
           * Se programa punto a punto con rampas lineales, y los tramos llanos
           * se fijan con setValueAtTime para que la rampa anterior no siga
           * subiendo. */
          var g0 = M.valorDeGanancia(clip, ya);
          try { cg.gain.cancelScheduledValues(cuando); } catch (e) {}
          cg.gain.setValueAtTime(g0, cuando);
          var pts = M.puntosDeGanancia(clip);
          var previo = g0;
          for (var i = 0; i < pts.length; i++) {
            var t = pts[i];
            if (t <= ya + 1e-9) continue;
            var g = M.valorDeGanancia(clip, t);
            try {
              if (Math.abs(g - previo) < 1e-6) {
                cg.gain.setValueAtTime(g, cuando + (t - ya));
              } else {
                cg.gain.linearRampToValueAtTime(g, cuando + (t - ya));
                previo = g;
              }
            } catch (e) { /* un valor raro no debe tumbar la reproducción */ }
          }

          source.connect(cg);
          cg.connect(gain);
          try { source.start(cuando, offset, durRestante); } catch (e) { return; }
          self.fuentes.push({ source: source, gain: cg, pista: pista.id });
        });
      });

      if (!this.fuentes.length) { this.detener(); return false; }

      /* El reloj: se lee del AudioContext, no de un temporizador, para que no
       * derive. El `setInterval` solo sirve para avisar al interfaz. */
      this._startTime = ahora;
      this._timer = setInterval(function () {
        if (!self.reproduciendo) return;
        self.posicion = self.inicioReproduccion +
          (self.ctx.currentTime - self._startTime);
        if (self.posicion >= fin + 0.02) {
          self.detener();
          self.posicion = fin;
          if (self.onPosicion) self.onPosicion(self.posicion, true);
          return;
        }
        if (self.onPosicion) self.onPosicion(self.posicion, false);
      }, 40);
      this.reproduciendo = true;
      return true;
    },

    /* ---------- Render offline (exportación) ---------- */

    /* Mezcla la composición a un AudioBuffer con un OfflineAudioContext.
     * Reutiliza ESTA misma programación, así que lo exportado es lo que se
     * oye. Devuelve una promesa con el AudioBuffer.
     *
     * OJO con el temporizador: `reproducir` siempre pone uno para avisar al
     * interfaz, pero aquí no hay interfaz que avisar. Si se deja vivo, se
     * queda midiendo un contexto offline que ya no existe. Se quita SOLO el
     * temporizador: las fuentes NO se desconectan, porque entonces el
     * renderizado saldría en silencio. */
    renderizar: function (comp, audios, desde, hasta) {
      var OfflineAC = raiz.OfflineAudioContext || raiz.webkitOfflineAudioContext;
      if (!OfflineAC) return Promise.reject(new Error("sin OfflineAudioContext"));
      if (!this.ctx) return Promise.reject(new Error("sin AudioContext"));

      var sr = this.ctx.sampleRate || 44100;
      var ini = (typeof desde === "number" && isFinite(desde)) ? Math.max(0, desde) : 0;
      var total = M.duracionComposicion(comp);
      var fin = (typeof hasta === "number" && isFinite(hasta)) ? hasta : total;
      if (!(fin > ini)) return Promise.reject(new Error((window.T ? window.T("multipista.noExportable","No hay nada que exportar") : "No hay nada que exportar")));      var dur = fin - ini;

      var anterior = this.ctx;
      var offline = new OfflineAC(2, Math.ceil(dur * sr), sr);

      /* El grafo se construye sobre el contexto offline. */
      this.ctx = offline;
      this.prepararBus();
      var arranco = this.reproducir(comp, ini, fin, audios);
      /* Solo el temporizador de interfaz. */
      if (this._timer) { clearInterval(this._timer); this._timer = null; }
      this.reproduciendo = false;

      /* Se restaura el contexto REAL antes de esperar el renderizado: si algo
       * falla, el motor ya está listo para sonar otra vez. */
      this.ctx = anterior;
      this.maestro = null;
      this.proteccion = null;
      this._busCtx = null;
      this.fuentes = [];
      this.ganancias = {};
      this.paneos = {};
      this.prepararBus();

      if (!arranco) return Promise.reject(new Error(T("em.compVacia", "composición vacía")));
      return offline.startRendering();
    }
  };

  EM.motor = Motor;
})(typeof window !== "undefined" ? window : globalThis);
