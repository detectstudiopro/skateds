/* Puente ESM del motor de transcripción (Basic Pitch de Spotify, Apache-2.0).
 *
 * Este módulo se importa DINÁMICAMENTE la primera vez que el usuario pide
 * una transcripción: al importarlo, el navegador descarga tf.min.js (UMD,
 * cargado antes como script clásico) a través del envoltorio ESM generado
 * (tf-esm-puente.mjs, vía el import map de index.html) y los tres módulos
 * del motor. Todo local: sin CDN ni envíos a ningún servicio.
 *
 * Expone el motor en window.MDS.motorTranscripcion para que el módulo
 * clásico de MDS (midi-transcripcion.js) lo use sin conocer ESM.
 */
import * as tf from '@tensorflow/tfjs';
import { BasicPitch } from './bp/inference.mjs';
import { outputToNotesPoly, addPitchBendsToNoteEvents, noteFramesToTime } from './bp/toMidi.mjs';

window.MDS = window.MDS || {};
window.MDS.motorTranscripcion = {
  tf: tf,
  BasicPitch: BasicPitch,
  outputToNotesPoly: outputToNotesPoly,
  addPitchBendsToNoteEvents: addPitchBendsToNoteEvents,
  noteFramesToTime: noteFramesToTime
};
