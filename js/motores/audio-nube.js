/* MusicDetectStudio — Audio en la nube del usuario.
 *
 * No es un segundo sistema de proyectos: sólo mueve los BINARIOS que la app
 * ya guarda en IndexedDB hasta la copia de servidor asociada a la cuenta.
 *
 * Reglas:
 *   · Cada binario va ligado a cuenta + proyecto + audio (`tema.id`).
 *   · Antes de guardar localmente una descarga se verifica tamaño y SHA-256.
 *   · Si algo falla, el archivo local original no se borra ni se sustituye.
 *   · La API nunca recibe rutas: sólo identificadores internos.
 */
(function () {
  "use strict";

  var BASE = "api/audio";

  function idOk(v) {
    v = String(v === undefined || v === null ? "" : v).trim();
    if (!v || v.length > 120) return "";
    return /^[A-Za-z0-9_:-]+$/.test(v) ? v : "";
  }

  function sha256(blob) {
    if (!blob || !window.crypto || !window.crypto.subtle) {
      return Promise.reject(new Error(T("nube.shaNo", "sha256 no disponible en este navegador")));
    }
    // `SubtleCrypto.digest` no acepta un Blob: primero hay que pasarlo a
    // ArrayBuffer. Sin esto, la subida fallaba en el navegador real.
    return blob.arrayBuffer().then(function (ab) {
      return window.crypto.subtle.digest("SHA-256", ab);
    }).then(function (buf) {
      var u8 = new Uint8Array(buf), s = "";
      for (var i = 0; i < u8.length; i++) {
        var h = u8[i].toString(16);
        s += (h.length === 1 ? "0" + h : h);
      }
      return s;
    });
  }

  function hexIgual(a, b) {
    return String(a || "").toLowerCase() ===
           String(b || "").toLowerCase();
  }

  function audioId(a) {
    /* `id` es el fichero remoto; `audio` es el `tema.id` local. Para guardar
       en IndexedDB hace falta el segundo, no el primero. */
    return idOk(a && a.audio) || "";
  }

  function guardar(proyectoId, audioId, blob, nombre) {
    var pid = idOk(proyectoId), aid = idOk(audioId);
    if (!pid || !aid || !blob) {
      return Promise.reject(new Error("datos de audio incompletos"));
    }
    if (blob.size > 64 * 1024 * 1024) {
      return Promise.reject(new Error(T("nube.limite", "el audio supera el límite de 64 MB")));
    }
    return sha256(blob).then(function (hash) {
      return fetch(BASE, {
        method: "POST",
        headers: {
          "Content-Type": blob.type || "application/octet-stream",
          "X-Metodo": "SAVE",
          "X-Proyecto": pid,
          "X-Audio": aid,
          "X-Nombre": encodeURIComponent(nombre || ("audio-" + aid)),
          "X-Tipo": blob.type || "application/octet-stream",
          "X-SHA256": hash
        },
        body: blob
      }).then(function (r) {
        return r.json();
      });
    });
  }

  function listar(proyectoId) {
    var pid = idOk(proyectoId);
    if (!pid) return Promise.reject(new Error(T("nube.proyNo", "proyecto no válido")));
    return fetch(BASE, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Metodo": "LIST" },
      body: JSON.stringify({ proyecto: pid })
    }).then(function (r) { return r.json(); });
  }

  function bajar(proyectoId, audioIdLocal) {
    var pid = idOk(proyectoId), aid = idOk(audioIdLocal);
    if (!pid || !aid) return Promise.reject(new Error("datos de audio incompletos"));
    var url = BASE + "?proyecto=" + encodeURIComponent(pid) +
              "&audio=" + encodeURIComponent(aid);
    return fetch(url).then(function (r) {
      if (!r.ok) {
        return r.json().then(function (j) {
          throw new Error((j && j.error) || T("nube.noBajar", "no se pudo bajar el audio"));
        });
      }
      var sha = r.headers.get("X-Audio-SHA256");
      return r.blob().then(function (blob) {
        if (!sha) throw new Error(T("nube.sinFirma", "el servidor no indicó la firma del audio"));
        return sha256(blob).then(function (h) {
          if (!hexIgual(h, sha)) {
            throw new Error(T("nube.noCoincide", "el audio descargado no coincide con su firma"));
          }
          return blob;
        });
      });
    });
  }

  function borrar(proyectoId, ids) {
    var pid = idOk(proyectoId);
    var limpios = (Array.isArray(ids) ? ids : [ids]).map(idOk).filter(Boolean);
    if (!pid || !limpios.length) {
      return Promise.reject(new Error("datos de audio incompletos"));
    }
    return fetch(BASE, {
      method: "POST",
      headers: { "Content-Type": "application/json", "X-Metodo": "DELETE" },
      body: JSON.stringify({ proyecto: pid, ids: limpios })
    }).then(function (r) { return r.json(); });
  }

  function bajarYGuardar(pid, aid, meta) {
    return bajar(pid, aid).then(function (blob) {
      if (blob.size !== Number(meta && meta.bytes || 0)) {
        throw new Error(T("nube.tamNo", "el tamaño no coincide"));
      }
      return sha256(blob).then(function (h) {
        if (meta && meta.sha256 && !hexIgual(h, meta.sha256)) {
          throw new Error(T("nube.firmaNo", "la firma no coincide con el proyecto"));
        }
        return MDS.proyecto.audio.guardar(aid, blob);
      });
    });
  }

  /* Sube el audio de un proyecto. Devuelve un resumen honesto: cuántos
     binarios subieron, cuántos ya estaban y qué falló, sin esconder nada. */
  function subirProyecto(proyectoId, temas, avance) {
    var pid = idOk(proyectoId);
    if (!pid) return Promise.reject(new Error(T("nube.proyNo", "proyecto no válido")));
    var lista = Array.isArray(temas) ? temas : [];
    var resumen = { subidos: 0, duplicados: 0, fallos: [] };
    if (!lista.length) return Promise.resolve(resumen);

    return lista.reduce(function (promesa, tema) {
      return promesa.then(function () {
        if (!tema || !tema.id) {
          resumen.fallos.push({ id: "", motivo: "tema sin identificador" });
          return null;
        }
        return MDS.proyecto.audio.obtener(tema.id).then(function (blob) {
          if (!blob) {
            resumen.fallos.push({ id: tema.id,
                                  motivo: "sin audio en este equipo" });
            return null;
          }
          return guardar(pid, tema.id, blob, tema.nombre).then(function (j) {
            if (!j || !j.ok) {
              resumen.fallos.push({ id: tema.id,
                                    motivo: (j && j.error) || T("nube.noSubir", "no se pudo subir") });
              return null;
            }
            if (j.duplicado) resumen.duplicados += 1;
            else resumen.subidos += 1;
            if (typeof avance === "function") {
              avance(resumen, tema.id);
            }
            return j;
          });
        }).catch(function (e) {
          resumen.fallos.push({ id: tema.id,
                                motivo: (e && e.message) || T("nube.errorSubida", "error de subida") });
          return null;
        });
      });
    }, Promise.resolve()).then(function () { return resumen; });
  }

  /* Baja el audio remoto y sólo lo guarda localmente si la firma coincide.
     No sobrescribe un archivo local válido con uno corrupto. */
  function bajarProyecto(proyectoId, avance) {
    var pid = idOk(proyectoId);
    if (!pid) return Promise.reject(new Error(T("nube.proyNo", "proyecto no válido")));
    var resumen = { bajados: 0, yaEstaban: 0, fallos: [] };

    return listar(pid).then(function (j) {
      if (!j || !j.ok || !Array.isArray(j.audios)) {
        throw new Error((j && j.error) || T("nube.noConsultar", "no se pudo consultar el audio"));
      }
      return j.audios.reduce(function (promesa, a) {
        return promesa.then(function () {
          var aid = audioId(a);
          if (!aid) {
            resumen.fallos.push({ id: "", motivo: "audio remoto sin identificador" });
            return null;
          }
          return MDS.proyecto.audio.obtener(aid).then(function (local) {
            if (local && a.sha256) {
              // Un archivo local del mismo tamaño puede estar corrupto: se
              // compara la firma antes de decidir que no hace falta bajarlo.
              return sha256(local).then(function (hLocal) {
                if (hexIgual(hLocal, a.sha256)) {
                  resumen.yaEstaban += 1;
                  return null;
                }
                return bajarYGuardar(pid, aid, a).then(function () {
                  resumen.bajados += 1;
                  if (typeof avance === "function") avance(resumen, aid);
                  return null;
                });
              });
            }
            if (local && local.size === Number(a.bytes || 0)) {
              // Sin firma remota no se puede comparar: sólo se evita duplicar
              // cuando el tamaño coincide.
              resumen.yaEstaban += 1;
              return null;
            }
            return bajarYGuardar(pid, aid, a).then(function () {
              resumen.bajados += 1;
              if (typeof avance === "function") avance(resumen, aid);
              return null;
            });
          }).catch(function (e) {
            resumen.fallos.push({ id: aid,
                                  motivo: (e && e.message) || "IndexedDB no disponible" });
            return null;
          });
        });
      }, Promise.resolve());
    }).then(function () { return resumen; }).catch(function (e) {
      resumen.fallos.push({
        id: "",
        motivo: (e && e.message) || T("nube.noConsultar", "no se pudo consultar el audio")
      });
      return resumen;
    });
  }

  window.MDS = window.MDS || {};
  MDS.motores = MDS.motores || {};
  MDS.motores.audioNube = {
    guardar: guardar,
    listar: listar,
    bajar: bajar,
    borrar: borrar,
    subirProyecto: subirProyecto,
    bajarProyecto: bajarProyecto,
    sha256: sha256
  };
})();
