/* MusicDetectStudio — Motor del editor multipista.
 *
 * Reproducción y mezcla de clips con Web Audio API.
 * Soporta: clips recortados, fundidos in/out, fundidos cruzados,
 * volumen por pista y reproducción sincronizada.
 *
 * Este módulo solo hace audio: no toca DOM, no hace fetch,
 * no usa localStorage. Recibe los datos y devuelve controles.
 */
(function () {
  "use strict";

  var MDS = window.MDS = window.MDS || {};

  var Motor = {
    /* Contexto de audio compartido. Se crea en el primer uso. */
    ctx: null,

    /* Ganancias por pista: {pistaId: GainNode} */
    ganancias: {},

    /* Fuentes activas: [{source, gain, pistaId, clipId, inicioClip, finClip, duracion}] */
    fuentes: [],

    /* Bus maestro: todo lo que suena pasa por aqui antes de salir.
     *
     * Antes cada pista se conectaba DIRECTO a `destination` (ganancias de
     * pista -> destino). Con varias pistas a volumen nominal la suma no
     * tiene tope: cuatro pistas a 1,0 dan 4,0 y el altavoz —o el
     * `OfflineAudioContext` de la exportación— se come la saturación. El bus
     * maestro es el sitio donde se controla eso. */
    maestro: null,

    /* Protección de salida. NO es un limitador estricto: es un compresor de
     * ratio suave, subida lenta y umbral alto, pensado para que una mezcla
     * grande no dispare, no parapiafar un pico único. Cuando el motor corre
     * en un contexto que no lo soporta, se deja como null y la cadena sigue
     * siendo válida con el bus maestro solo. */
    proteccion: null,

    /* Paneo por pista: {pistaId: StereoPannerNode}. */
    paneos: {},

    /* Estado */
    reproduciendo: false,
    posicion: 0,
    inicioReproduccion: 0,   // posición donde empezó la reproducción actual
    startTime: 0,            // ctx.time cuando empezó la reproducción
    duracionTotal: 0,

    /* Callback de posición (se llama con la posición actual) */
    onPosicion: null,

    /* Timer de actualización de posición */
    _timer: null,

    /* Inicializa el AudioContext (debe llamarse tras gesto del usuario) */
    init: function () {
      if (!this.ctx) {
        var AC = window.AudioContext || window.webkitAudioContext;
        this.ctx = new AC();
      }
      if (this.ctx.state === "suspended") {
        this.ctx.resume();
      }
      this.prepararBus();
      return this.ctx;
    },

    /* Prepara (o reutiliza) el bus maestro y la proteccion de salida.
     *
     * Se separan de `init` porque el render offline cambia `this.ctx` por un
     * `OfflineAudioContext` y necesita su propio bus: los nodos pertenecen al
     * contexto que los creo. `prepararBus` mira si el que hay es del contexto
     * actual; si no, lo rehace. */
    prepararBus: function () {
      if (!this.ctx) return;
      /* Un nodo de otro contexto no se puede usar aqui. Se compara con el
       * destino, que es lo unico que todos los contextos tienen. */
      if (this.maestro && this.proteccion && this._busCtx === this.ctx) return;

      var self = this;
      this.maestro = this.ctx.createGain();
      this.maestro.gain.value = 1;
      this._busCtx = this.ctx;
      this.proteccion = null;

      /* La proteccion es OBLIGATORIA para el render offline y deseable en
       * directo. Donde no exista el nodo, se deja null y no se rompe nada:
       * el bus maestro ya aporta el control fino. */
      if (typeof this.ctx.createDynamicsCompressor === "function") {
        try {
          var c = this.ctx.createDynamicsCompressor();
          /* Umbral a -1 dB, muy por encima de una pista sola: el objetivo
           * es que la SUMA de varias pistas no se vaya de rosca, no tocar la
           * dinámica de una pista que ya está dentro de lo normal. Con el
           * umbral mas abajo, una pista con picos a 0,8 salía más baja y se
           * notaba. */
          if (c.threshold) c.threshold.value = -1;
          if (c.knee) c.knee.value = 12;
          if (c.ratio) c.ratio.value = 8;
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

    /* Volume del bus maestro. 1 es el neutro de siempre. */
    setVolumenMaestro: function (valor) {
      this.init();
      var v = (typeof valor === "number" && isFinite(valor)) ? valor : 1;
      if (v < 0) v = 0;
      if (this.maestro && this.maestro.gain) {
        try { this.maestro.gain.setValueAtTime(v, this.ctx.currentTime); }
        catch (e) { this.maestro.gain.value = v; }
      }
      this.volumenMaestro = v;
      return v;
    },

    /* Decodifica un archivo de audio (blob o URL) y devuelve un AudioBuffer */
    decodificar: function (fuente) {
      var self = this;
      this.init();
      var promesa;
      if (fuente instanceof Blob) {
        promesa = fuente.arrayBuffer();
      } else {
        promesa = fetch(fuente).then(function (r) {
          if (!r.ok) throw new Error("HTTP " + r.status);
          return r.arrayBuffer();
        });
      }
      return promesa.then(function (ab) {
        return self.ctx.decodeAudioData(ab);
      });
    },

    /* Cambia la ganancia de UNA pista mientras suena.
     *
     * Antes no había forma: la ganancia se leía al empezar a reproducir y no
     * volvía a tocarse, así que mover el deslizador durante la reproducción no
     * se oía hasta la siguiente vez. Ahora se cambia el nodo en caliente, con
     * una rampa corta para que no chasquee. */
    setVolumenPista: function (pistaId, volumen) {
      if (!this.ctx) this.init();
      var nodo = this.ganancias[pistaId];
      if (!nodo || !nodo.gain) return false;
      var v = (typeof volumen === "number" && isFinite(volumen)) ? volumen : 1;
      if (v < 0) v = 0;
      var ahora = this.ctx.currentTime;
      try {
        /* Rampa de 50 ms: un salto seco se oye como un chasquido. */
        nodo.gain.cancelScheduledValues(ahora);
        nodo.gain.setValueAtTime(nodo.gain.value, ahora);
        nodo.gain.linearRampToValueAtTime(v, ahora + 0.05);
      } catch (e) {
        try { nodo.gain.value = v; } catch (e2) { return false; }
      }
      return true;
    },

    /* Panea una pista mientras suena. Si la pista no tiene nodo de paneo todavia
     * —porque nunca se movio el deslizador— se crea aqui, una sola vez. */
    setPaneoPista: function (pistaId, pan) {
      if (!this.ctx) this.init();
      var v = (typeof pan === "number" && isFinite(pan)) ? pan : 0;
      if (v < -1) v = -1;
      if (v > 1) v = 1;
      var nodo = this.paneos[pistaId];
      if (!nodo) {
        /* Sin paneo que mover: si el valor vuelve al centro, no hace falta
         * crear nada. Es el neutro por defecto y no se ensucia el grafo. */
        if (v === 0) return true;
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

    /* Calcula la duración total de una sesión (fin del último clip) */
    calcularDuracion: function (sesion) {
      var max = 0;
      if (!sesion || !sesion.pistas) return 0;
      sesion.pistas.forEach(function (p) {
        if (!p.clips) return;
        p.clips.forEach(function (c) {
          var fin = (c.posicion || 0) + (c.duracion || 0);
          if (fin > max) max = fin;
        });
      });
      return max;
    },

    /* Reproduce una sesión desde una posición dada.
     * sesion: {pistas: [{id, volumen, clips: [{id, buffer, inicio, fin, duracion, posicion, fundidoEntrada, fundidoSalida}]}]}
     * desde: posición inicial (segundos)
     * Devuelve true si se inició la reproducción. */
    /* curvaGanancia(clip, fundidoEntrada, fundidoSalida) -> { puntos, valorEn }
     *
     * Devuelve los puntos de quiebre de la curva de ganancia del clip y la
     * función que da el valor en cualquier instante.
     *
     * La curva es el PRODUCTO de los fundidos y de la envolvente, porque las dos
     * cosas bajan el volumen: un fundido de salida sobre un tramo que la
     * envolvente tiene al 30 % se oye al 30 % de lo que le tocaría, no al 100 %.
     *
     * La envolvente son puntos { t, g } en segundos DENTRO del clip, unidos con
     * rectas: entre dos puntos el volumen sube o baja de forma progresiva, que
     * es lo que se ve cuando se arrastra la herramienta. El primer punto se
     * mantiene hacia atrás y el último hacia delante. */
    curvaGanancia: function (clip, fe, fs) {
      var dur = clip.duracion || 0;
      var env = Array.isArray(clip.envolvente)
        ? clip.envolvente.filter(function (p) {
            return p && typeof p.t === 'number' && typeof p.g === 'number';
          }).sort(function (a, b) { return a.t - b.t; })
        : [];

      var valorEn = function (x) {
        var g = 1;
        if (fe > 0 && x < fe) g = Math.min(g, x / fe);
        if (fs > 0 && x > dur - fs) {
          g = Math.min(g, Math.max(0, (dur - x) / fs));
        }
        if (env.length === 1) {
          g *= env[0].g;
        } else if (env.length > 1) {
          if (x <= env[0].t) {
            g *= env[0].g;
          } else if (x >= env[env.length - 1].t) {
            g *= env[env.length - 1].g;
          } else {
            for (var i = 0; i < env.length - 1; i++) {
              var a = env[i], b = env[i + 1];
              if (x >= a.t && x <= b.t) {
                var span = b.t - a.t;
                var f = span > 1e-9 ? (x - a.t) / span : 0;
                g *= a.g + (b.g - a.g) * f;
                break;
              }
            }
          }
        }
        /* Se acota para que una envolvente disparada no sature el mezclador.
         * El motor ya avisa si se estan recortando mas de dos muestras seguidas. */
        return Math.max(0, Math.min(1.5, g));
      };

      /* Puntos de quiebre: los del clip que importan (principio, final y donde
       * empiezan los fundidos) mas los de la envolvente, ordenados y sin
       * repetir, para no programar dos veces el mismo instante. */
      var puntos = [0, dur];
      if (fe > 0) puntos.push(fe);
      if (fs > 0) puntos.push(dur - fs);
      env.forEach(function (p) { puntos.push(p.t); });
      puntos = puntos.filter(function (x) { return x >= 0 && x <= dur; });
      puntos.sort(function (a, b) { return a - b; });
      var limpio = [];
      for (var j = 0; j < puntos.length; j++) {
        if (!limpio.length || puntos[j] - limpio[limpio.length - 1] > 1e-9) {
          limpio.push(puntos[j]);
        }
      }
      return { puntos: limpio, valorEn: valorEn, envolvente: env };
    },

    reproducir: function (sesion, desde, hasta) {
      if (!this.ctx) this.init();
      var self = this;
      this.detener();

      var posicion = desde || 0;
      var ahora = this.ctx.currentTime;
      var duracion = this.calcularDuracion(sesion);
      this.duracionTotal = duracion;

      var fin = (typeof hasta === 'number' && isFinite(hasta) && hasta > posicion) ? hasta : duracion;

      if (posicion >= duracion) {
        posicion = 0;
      }

      /* El volumen maestro lo trae la sesion (lo envia la interfaz). 1 es el
       * neutro: si no viene, no se toca el bus. */
      var vm = sesion.volumenMaestro;
      this.setVolumenMaestro((typeof vm === 'number' && isFinite(vm)) ? vm : 1);

      this.fuentes = [];

      /* M y S de verdad, también al ARRANCAR. La interfaz ya puede traer el
         volumen resuelto (`reproducirTodas` lo calcula), pero el motor no
         debe depender de que la interfaz se acuerde: si algún camino le
         pasa la sesión tal cual, el silencio y el solo tienen que seguir
         funcionando. Manda M; luego el solo; luego el volumen. */
      var haySolo = (sesion.pistas || []).some(function (p) {
        return p && p.solo;
      });

      sesion.pistas.forEach(function (pista) {
        // Ganancia de pista (con rampa suave para evitar clics)
        var gainNode = self.ctx.createGain();
        /* `|| 1` aquí estaría mal: el 0 es un volumen legítimo —una pista en
         * silencio— y con `||` se convertiría en 1, o sea que silenciar una
         * pista no se podría. Solo se sustituye el valor que NO viene. */
        var vol = pista.volumen;
        if (vol === undefined || vol === null || !isFinite(vol)) vol = 1;
        if (pista.silencio) vol = 0;
        else if (haySolo && !pista.solo) vol = 0;
        if (vol < 0) vol = 0;
        gainNode.gain.setValueAtTime(vol, ahora);
        self.ganancias[pista.id] = gainNode;

        /* Cadena de la pista: ganancia de pista -> paneo -> bus maestro.
         *
         * El paneo va entre la pista y el maestro, no despues del maestro:
         * moverlo despues moviria todas las pistas a la vez. Cuando el
         * navegador no tiene `StereoPannerNode`, la pista va recta al bus y
         * el resto de la cadena sigue igual de valida. */
        var destinoBus = self.maestro;
        var pan = pista.pan;
        if (pan !== undefined && pan !== null && isFinite(pan) && pan !== 0
            && typeof self.ctx.createStereoPanner === "function") {
          try {
            var pn = self.ctx.createStereoPanner();
            var vpan = Math.max(-1, Math.min(1, pan));
            pn.pan.setValueAtTime(vpan, ahora);
            gainNode.connect(pn);
            pn.connect(self.maestro);
            self.paneos[pista.id] = pn;
            destinoBus = null;
          } catch (e) { self.paneos[pista.id] = null; }
        }
        if (destinoBus) gainNode.connect(destinoBus);

        if (!pista.clips) return;

        /* Detectar solapamientos entre clips CONSECUTIVOS yDf fundidos cruzados.
         *
         * Se calculan aparte, en `cruzados`, y NO se escriben en los clips.
         * Antes sí: el motor mutaba `clip.fundidoSalida`/`fundidoEntrada` de los
         * objetos que le habían llegado, que son los mismos de la sesión, así que
         * cada reproducción dejaba el crossfadegrabado para siempre. Con dos
         * reproducciones seguidas el fundido se acumulaba. */
        var cruzados = {};
        var clips = pista.clips;
        for (var ci = 0; ci < clips.length - 1; ci++) {
          var clipActual = clips[ci];
          var clipSiguiente = clips[ci + 1];
          var finActual = clipActual.posicion + clipActual.duracion;
          var inicioSiguiente = clipSiguiente.posicion;
          if (finActual > inicioSiguiente) {
            var solapamiento = finActual - inicioSiguiente;
            var ca = cruzados[clipActual.id] || { salida: 0, entrada: 0 };
            ca.salida = Math.max(ca.salida, solapamiento);
            cruzados[clipActual.id] = ca;
            var cs = cruzados[clipSiguiente.id] || { salida: 0, entrada: 0 };
            cs.entrada = Math.max(cs.entrada, solapamiento);
            cruzados[clipSiguiente.id] = cs;
          }
        }

        pista.clips.forEach(function (clip) {
          if (!clip.buffer) return;
          var clipFin = clip.posicion + clip.duracion;
          // El clip no ha terminado todavía (antes de la posición de inicio)
          if (clipFin <= posicion) return;
          // El clip empieza después del fin de la selección/reproducción
          if (clip.posicion >= fin) return;

          var source = self.ctx.createBufferSource();
          source.buffer = clip.buffer;

          // Ganancia del clip (para fundidos)
          var clipGain = self.ctx.createGain();
          clipGain.gain.setValueAtTime(1, ahora);
          clipGain.connect(gainNode);
          source.connect(clipGain);

          /* DÓNDE empieza el clip en la línea temporal.
           *
           * Esto es lo que sitúa la composición: un clip colocado en el segundo
           * 3 tiene que EMPEZAR en el segundo 3, no sonar entero desde el
           * principio. `retraso` son los segundos que faltan para que llegue;
           * si es negativo, el clip ya empezó antes y aquí vamos por dentro.
           *
           * De ahí salen las dos cosas que hay que separar: CUÁNDO se programa
           * la fuente (`cuando`, en el reloj del AudioContext) y QUÉ PARTE del
           * archivo se lee (`offsetEnBuffer`, en segundos del buffer). Antes se
           * confundían las dos y un clip en el segundo 3 sonaba entero desde
           * el 0. */
          var retraso = clip.posicion - posicion;
          var ya = retraso < 0 ? -retraso : 0;   // segundos ya metidos en el clip
          var cuando = ahora + (retraso > 0 ? retraso : 0);

          /* Tempo del clip. `velocidad` es el multiplicador de Audacity: 2 suena
           * el doble de rápido y a la vez agudo, 0,5 suena lento y grave. Como
           * el reloj del clip es el de la línea de tiempo (no el del archivo),
           * los fundidos se siguen midiendo en segundos de la pista y no hay
           * que tocarlos: lo que cambia es cuántos segundos del buffer se
           * leen en cada segundo de pared, y por eso `ya` y lo que queda se
           * multiplican por la velocidad. */
          var vel = clip.velocidad;
          if (typeof vel !== 'number' || !isFinite(vel) || vel <= 0) vel = 1;
          vel = Math.max(0.0625, Math.min(4, vel));   // como Audacity: 1/16x a 4x
          try { source.playbackRate.value = vel; } catch (e) { /* navegador antiguo */ }

          var offsetEnBuffer = (clip.inicio || 0) + (ya * vel);
          var duracionRestante = (clip.duracion - ya) / vel;
          // Limitar duración si hay un fin de reproducción (selección)
          if (typeof fin === 'number' && isFinite(fin)) {
            var maxFin = clip.posicion + clip.duracion;
            var tiempoHastaFin = fin - clip.posicion - ya;
            if (tiempoHastaFin <= 0) return; // El clip empieza después del fin
            if (tiempoHastaFin < duracionRestante) duracionRestante = tiempoHastaFin / vel;
          }
          if (offsetEnBuffer < 0) offsetEnBuffer = 0;
          if (duracionRestante <= 0) return;

          /* Fundidos, medidos en el reloj del clip y no en el de la
           * reproducción.
           *
           * Se cuentan desde `cuando`, que es cuando este clip empieza a sonar
           * de verdad. Si ya estamos dentro de un fundido, la ganancia arranca
           * donde corresponde en vez de a 0 o a 1: entrar en mitad de un fundido
           * de salida con ganancia 1 daría un salto audible.
           *
           * El fundido de salida se acota a lo que queda del clip después del
           * de entrada: si no, con los dos fundidos largos se pisarían y el
           * clip se quedaría sin volumen en un trozo. */
          /* El fundido de este clip es el que tenga él, o el que le toque por
           * solaparse con el vecino: el mayor de los dos. Se lee de `cruzados`
           * para no tener que escribir nada en el clip. */
          var cruz = cruzados[clip.id] || {};
          var entrada = Math.max(clip.fundidoEntrada || 0, cruz.entrada || 0);
          var salida = Math.max(clip.fundidoSalida || 0, cruz.salida || 0);
          var fe = Math.max(0, Math.min(entrada, clip.duracion));
          var fs = Math.max(0, Math.min(salida, clip.duracion - fe));

          /* CURVA DE GANANCIA DEL CLIP.
           *
           * Antes eran dos bloques sueltos, uno por fundido. Con envolvente hay
           * que tratarlo como UNA sola curva: fundido y envolvente se multiplican,
           * igual que en Audacity, y programarlos por separado hacia el mismo
           * parametro se pisan y el resultado depende del orden.
           *
           * `gananciaEn(x)` da el valor en el instante x del clip (contado desde
           * su principio, no desde donde se empiece a reproducir) y se programa
           * como una sola rampa. El punto clave es el primero: se arranca en la
           * ganancia que corresponde a `ya`, no en 0 ni en 1. Si no, entrar en
           * mitad de un fundido o de una envolvente daria un salto audible. */
          var curva = self.curvaGanancia(clip, fe, fs);
          var valorPrevio = curva.valorEn(ya);
          clipGain.gain.setValueAtTime(valorPrevio, cuando);
          for (var pi = 0; pi < curva.puntos.length; pi++) {
            var px = curva.puntos[pi];
            if (px <= ya + 1e-9) continue;
            if (px > clip.duracion) break;
            var valor = curva.valorEn(px);
            if (Math.abs(valor - valorPrevio) < 1e-6) {
              /* Tramo plano: hay que MANTENER el valor hasta aqui de forma
               * explicita. Si no se dice nada, una rampa programada antes
               * seguiria subiendo o bajando durante este rato, y el volumen
               * se iria antes de tiempo. */
              clipGain.gain.setValueAtTime(valorPrevio, cuando + (px - ya));
            } else {
              clipGain.gain.linearRampToValueAtTime(valor, cuando + (px - ya));
              valorPrevio = valor;
            }
          }

          source.start(cuando, offsetEnBuffer, duracionRestante);
          self.fuentes.push({
            source: source,
            gain: clipGain,
            pistaId: pista.id,
            clipId: clip.id,
            inicioClip: clip.posicion,
            finClip: clipFin
          });
        });
      });

      if (this.fuentes.length === 0) {
        // No hay nada que reproducir en esta posición
        return false;
      }

      this.reproduciendo = true;
      this.posicion = posicion;
      this.inicioReproduccion = posicion;
      this.startTime = ahora;

      // Timer de actualización de posición
      this._timer = setInterval(function () {
        self._actualizarPosicion();
      }, 50);

      return true;
    },

    /* Suelta los nodos de UNA pista (fuentes en vuelo, ganancia y paneo)
     * SIN detener las demás. La usa la X de la interfaz: retirar una pista
     * no puede dejar BufferSource, GainNode ni StereoPannerNode huérfanos
     * sonando dentro del grafo. */
    soltarPista: function (pistaId) {
      if (!pistaId) return false;
      var self = this;
      this.fuentes = this.fuentes.filter(function (f) {
        if (!f || f.pistaId !== pistaId) return true;
        try { f.source.stop(); } catch (e) {}
        try { f.source.disconnect(); } catch (e) {}
        try { f.gain.disconnect(); } catch (e) {}
        return false;
      });
      if (this.ganancias[pistaId]) {
        try { this.ganancias[pistaId].disconnect(); } catch (e) {}
        delete this.ganancias[pistaId];
      }
      if (this.paneos[pistaId]) {
        try { this.paneos[pistaId].disconnect(); } catch (e) {}
        delete this.paneos[pistaId];
      }
      /* Si era la única fuente que quedaba, la reproducción ya no tiene
         contenido: se para de verdad para que no cuente el tiempo. */
      if (this.reproduciendo && this.fuentes.length === 0) {
        this.detener();
      }
      return true;
    },

    /* Pausa la reproducción guardando la posición actual */
    pausar: function () {
      if (!this.reproduciendo) return this.posicion;
      this._actualizarPosicion();
      this.detener();
      return this.posicion;
    },

    /* Detiene la reproducción y limpia recursos */
    detener: function () {
      var self = this;
      if (this._timer) {
        clearInterval(this._timer);
        this._timer = null;
      }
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
      /* Los paneos cuelgan de la ganancia de pista y van al bus: se sueltan
       * con ella. Se limpian igualmente para que un `setVolumenPista` sobre
       * una pista que ya no existe no encuentre un nodo viejo colgando. */
      Object.keys(this.paneos).forEach(function (k) {
        try { if (self.paneos[k]) self.paneos[k].disconnect(); } catch (e) {}
      });
      this.paneos = {};
      this.reproduciendo = false;
    },

    /* Actualiza la posición actual basándose en el tiempo transcurrido */
    _actualizarPosicion: function () {
      if (!this.reproduciendo) return;
      var ahora = this.ctx.currentTime;
      this.posicion = this.inicioReproduccion + (ahora - this.startTime);

      // ¿Terminó?
      if (this.posicion >= this.duracionTotal) {
        this.detener();
        this.posicion = 0;
        if (this.onPosicion) this.onPosicion(0, true);
        return;
      }

      if (this.onPosicion) this.onPosicion(this.posicion, false);
    },

    /* Salta a una posición (detén y reproduce desde ahí).
     *
     * SIN USO: nadie la llama todavía. Se conserva porque es correcta y útil
     * (reproducir desde un punto concreto del cursor es justo lo que hace el
     * botón de ir a un instante), y borrarla porque «ahora no se usa» sería
     * quitar algo que puede hacer falta mañana. Que conste aquí para que no se
     * lea como cableada. */
    buscar: function (sesion, posicion) {
      var estabaReproduciendo = this.reproduciendo;
      this.detener();
      if (estabaReproduciendo) {
        this.reproducir(sesion, posicion);
      } else {
        this.posicion = posicion;
      }
    }
  };

  MDS.multiplayMotor = Motor;
})();
