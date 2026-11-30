/* MusicDetectStudio — Composition Engine (determinista).
 * Fragmentos, orden, recortes, fundidos, offsets de timeline. */
window.MDS = window.MDS || {};
MDS.motores = MDS.motores || {};

MDS.motores.composicion = (function () {

  function nueva() { return { fragmentos: [] }; }

  function addFrag(comp, datos) {
    // datos: {temaId, temaNombre, inicio, fin, duracion_tema}
    if (!(datos.fin > datos.inicio)) {
      throw new Error("El fragmento debe terminar después de empezar");
    }
    if (datos.inicio < 0 || datos.fin > datos.duracion_tema + 0.05) {
      throw new Error(T("composicion.fragmentoSale", "El fragmento sale del tema (tema dura ") +
        datos.duracion_tema.toFixed(1) + T("composicion.fragmentoSale", " s)"));
    }
    comp.fragmentos.push({
      temaId: datos.temaId,
      temaNombre: datos.temaNombre || "",
      inicio: +datos.inicio.toFixed(3),
      fin: +datos.fin.toFixed(3),
      duracion_tema_fuente: datos.duracion_tema || null,
      fade_in: 0,
      fade_out: 0,
      transicion: "corte"        // corte | fundido
    });
    return comp.fragmentos[comp.fragmentos.length - 1];
  }

  function eliminar(comp, i) {
    if (i >= 0 && i < comp.fragmentos.length) comp.fragmentos.splice(i, 1);
  }

  function mover(comp, i, dir) {
    var j = i + dir;
    if (i < 0 || i >= comp.fragmentos.length) return;
    if (j < 0 || j >= comp.fragmentos.length) return;
    var f = comp.fragmentos.splice(i, 1)[0];
    comp.fragmentos.splice(j, 0, f);
  }

  function recortar(comp, i, inicio, fin) {
    var f = comp.fragmentos[i];
    if (!f) return;
    if (inicio !== undefined && inicio !== null) f.inicio = Math.max(0, +inicio.toFixed(3));
    if (fin !== undefined && fin !== null) f.fin = Math.max(f.inicio + 0.1, +fin.toFixed(3));
  }

  function duracionFrag(f) { return Math.max(0, f.fin - f.inicio); }

  /* Duración total: los fundidos entre fragmentos solapan (no suman doble): */
  function duracion(comp) {
    var total = 0;
    comp.fragmentos.forEach(function (f) {
      total += duracionFrag(f);
      if (f.transicion === "fundido" && total > 0) {
        total -= Math.min(f.fade_in || 0.5, duracionFrag(f) / 2);
      }
    });
    return total;
  }

  function offsets(comp) {
    var t = 0, out = [];
    comp.fragmentos.forEach(function (f, i) {
      var d = duracionFrag(f);
      var solape = 0;
      if (f.transicion === "fundido" && t > 0) {
        solape = Math.min(f.fade_in || 0.5, d / 2);
      }
      var ini = t - solape;
      out.push({
        indice: i,
        temaNombre: f.temaNombre,
        temaId: f.temaId,
        inicio_local: f.inicio,
        fin_local: f.fin,
        offset_inicio: +ini.toFixed(3),
        offset_fin: +(ini + d).toFixed(3),
        duracion: +d.toFixed(3),
        fade_in: f.fade_in,
        fade_out: f.fade_out,
        transicion: f.transicion
      });
      t = ini + d;
    });
    return out;
  }

  function aplicarFades(comp, segundos) {
    var s = segundos || 0.6;
    comp.fragmentos.forEach(function (f, i) {
      var d = duracionFrag(f);
      f.fade_in = i === 0 ? 0 : Math.min(s, d / 3);
      f.fade_out = i === comp.fragmentos.length - 1 ? 0 : Math.min(s, d / 3);
      f.transicion = (i > 0) ? "fundido" : "corte";
    });
  }

  function cambiarOrden(comp, i, j) {
    if (i < 0 || j < 0 || i >= comp.fragmentos.length || j >= comp.fragmentos.length) return;
    var f = comp.fragmentos.splice(i, 1)[0];
    comp.fragmentos.splice(j, 0, f);
  }

  return {
    nueva: nueva,
    addFrag: addFrag,
    eliminar: eliminar,
    mover: mover,
    recortar: recortar,
    duracion: duracion,
    duracionFrag: duracionFrag,
    offsets: offsets,
    aplicarFades: aplicarFades,
    cambiarOrden: cambiarOrden
  };
})();
