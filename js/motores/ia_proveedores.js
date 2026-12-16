/* MusicDetectStudio — Proveedores de IA (Groq / Vireonix / FreeLLMAPI / OpenCode).
 * Las llamadas van al proxy local (/api/ia): la clave de Groq vive SOLO
 * en el servidor (ia_groq.key) y nunca llega al navegador.
 * Filosofía: la IA nunca valida reglamento; solo explica/propone. */
(function () {
  function llamar(prompt, contexto, proveedor) {
    /* La tarea viaja explícita (validacion / coreografia / compositor): es lo
       que permite al servidor registrar QUÉ función de SkateDS se usó, no solo
       que alguien llamó a la IA. */
    var tarea = (contexto && contexto.tipo) ? String(contexto.tipo) : "general";
    return fetch("api/ia", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ proveedor: proveedor, prompt: prompt,
                             contexto: contexto || "", tarea: tarea })
    })
      .then(function (r) { return r.json(); })
      .then(function (j) {
        /* Permiso denegado por el servidor (usuario bloqueado, IA apagada o
           hace falta cuenta): el mensaje es el que pone el administrador, y se
           ve TAL CUAL en todos los módulos. No es un error del proveedor y no
           se disfraza de «la IA no respondió». */
        if (j.ia_bloqueada) {
          var eBloq = document.getElementById("estado-ia");
          if (eBloq) eBloq.textContent = j.error;
          var errBloq = new Error(j.error);
          errBloq.bloqueado = true;
          errBloq.codigo = j.codigo;
          throw errBloq;
        }
        if (!j.ok) {
          /* Respuesta parcial: NO es completa, pero no se tira. Se deja
             visible en el estado de IA y se adjunta al error para que las
             funciones del motor puedan conservarla. */
          var parcial = String(j.parcial || "");
          if (parcial.trim()) {
            var eParcial = document.getElementById("estado-ia");
            if (eParcial) {
              var rutaParcial = (j.ruta || []).join(" → ");
              eParcial.textContent = T("ia.resultadoParcial",
                { ruta: rutaParcial },
                "Resultado parcial (" + (rutaParcial || "varias fuentes") + "); no completo");
            }
          }
          var err = new Error(j.error || T("ia.error", "error de IA"));
          err.parcial = parcial;
          err.ruta = j.ruta || [];
          /* Proveedor forzado por el administrador: el servidor no conmuta a
             escondidas, y aquí tampoco se promete otra cosa. */
          err.forzado = !!j.forzado;
          throw err;
        }
        /* Transparencia: la etiqueta de al lado ya pone «IA», así que aquí
           solo va qué motor respondió y con qué modelo. Si no se repite el
           proveedor elegido en el desplegable, que ya se ve.
           Cuando la respuesta ha pasado por varios modelos (el orquestador
           §8 cambia de fuente y junta lo parcial), se enseña el recorrido
           completo: «Modelos utilizados: a → b». Nunca el motivo de ningún
           fallo: eso se queda en el registro del servidor. */
        var e = document.getElementById("estado-ia");
        if (e && j.proveedor) {
          var ruta = j.ruta || [];
          if (ruta.length > 1) {
            e.textContent = T("ia.modelosUsados", { ruta: ruta.join(" → ") },
                              "Modelos utilizados: " + ruta.join(" → "));
          } else {
            e.textContent = j.proveedor + (j.modelo ? " · " + j.modelo : "");
          }
          e.setAttribute("title", el ? el("ia.respondio") : T("ia.respondio", "Respondió"));
        }
        return j.texto || "";
      });
  }

  MDS.motores.ia.registrarProveedor("groq", {
    nombre: "Groq",
    gratis: true,
    modelos: ["openai/gpt-oss-120b", "openai/gpt-oss-20b", "qwen/qwen3.8-27b"],
    llamar: function (prompt, contexto) { return llamar(prompt, contexto, "groq"); }
  });

  MDS.motores.ia.registrarProveedor("vireonix", {
    nombre: "Vireonix",
    gratis: true,
    modelos: ["auto"],
    llamar: function (prompt, contexto) { return llamar(prompt, contexto, "vireonix"); }
  });

  // FreeLLMAPI y OpenCode existen ya en el servidor (catálogo dinámico y
  // orquestador), pero no estaban registrados aquí: elegirlos en el
  // desplegable dejaba `activo = null` y la IA quedaba desactivada SIN
  // decirlo. Se registran con la misma vía `/api/ia` que los demás: quien
  // decide disponibilidad y capacidades es el servidor, no el navegador.
  MDS.motores.ia.registrarProveedor("freellmapi", {
    nombre: "FreeLLMAPI",
    gratis: true,
    modelos: ["auto"],
    llamar: function (prompt, contexto) { return llamar(prompt, contexto, "freellmapi"); }
  });

  // NVIDIA (Step 5 Preview): mismo canal /api/ia que los demás. La clave
  // (ia_nvidia.key) vive SOLO en el servidor; el navegador solo pide.
  MDS.motores.ia.registrarProveedor("nvidia", {
    nombre: "NVIDIA",
    gratis: true,
    modelos: ["stepfun-ai/step-5-preview"],
    llamar: function (prompt, contexto) { return llamar(prompt, contexto, "nvidia"); }
  });

  // Runcomputer (v15.20.39): solo sus modelos GRATUITOS. La clave
  // (ia_runcomputer.key) vive SOLO en el servidor; el navegador solo pide.
  MDS.motores.ia.registrarProveedor("runcomputer", {
    nombre: "Runcomputer",
    gratis: true,
    modelos: ["deepseek-v4.1-flash-1017", "subq-savant-1.4-free"],
    llamar: function (prompt, contexto) { return llamar(prompt, contexto, "runcomputer"); }
  });

  // FreeInference (v15.20.40): GLM-5.3 Flash. La clave
  // (ia_freeinference.key) vive SOLO en el servidor; el navegador solo pide.
  MDS.motores.ia.registrarProveedor("freeinference", {
    nombre: "FreeInference",
    gratis: true,
    modelos: ["glm-5.3-flash"],
    llamar: function (prompt, contexto) { return llamar(prompt, contexto, "freeinference"); }
  });

  MDS.motores.ia.registrarProveedor("opencode", {
    nombre: "OpenCode",
    gratis: true,
    modelos: ["auto"],
    llamar: function (prompt, contexto) { return llamar(prompt, contexto, "opencode"); }
  });

  // "auto": failover silencioso gestionado por el orquestador del
  // servidor (Groq → Vireonix → FreeLLMAPI → modelos de OpenCode, en el
  // orden que marca su puntuación). Aquí no se repite la lista: si un
  // proveedor falla, el servidor ya saltó al siguiente.
  MDS.motores.ia.registrarProveedor("auto", {
    nombre: "Auto (orquestador)",
    gratis: true,
    modelos: ["auto"],
    llamar: function (prompt, contexto) { return llamar(prompt, contexto, "auto"); }
  });
})();
