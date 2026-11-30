/* JCH 3D · Registro de salones.
 * Salón Encanto se dibuja en model.js; el Salón de los Espejos vive en venue-espejos.js
 * (levantamiento medido del salón real). Este archivo expone una API común para editor,
 * visor y validación: medidas, niveles de piso, obstáculos, vistas y opciones por salón. */
(() => {
'use strict';
const E = () => window.JCHEspejos;   // se resuelve al usarlo: no depende del orden de carga
const names = { encanto: 'Salón Encanto', espejos: 'Salón de los Espejos' };
const isE = s => !!s && s.venue === 'espejos';

function metrics(s) {
  if (isE(s)) return E().metrics(s);
  const W = s && s.extent === 'outside' ? 23 : 20;
  return { W, D: 20, minX: 3, split: W * 0.4, entryX: (W + 3) / 2, floorW: 7.3, floorD: 5, estimated: false, fixedFloor: false, hasUpper: false };
}
const surface = (s, x, z, piso = 0) => (isE(s) ? E().surface(s, x, z, piso) : 0);
const upperAt = (s, x, z) => (isE(s) ? E().upperAt(s, x, z) : false);
const obstacles = s => (isE(s) ? E().obstacles(s) : []);
const views = s => (isE(s) ? E().views(s) : []);
const optionDefs = venue => (venue === 'espejos' ? E().optionDefs() : []);
const normalizeOptions = (venue, o) => (venue === 'espejos' ? E().normalizeOptions(o) : {});
function defaults(venue = 'encanto') {
  if (typeof venue !== 'string' || !Object.prototype.hasOwnProperty.call(names, venue)) throw Error('Salón no válido');
  return venue === 'espejos' ? E().defaults() : { version: 1, venue, extent: 'inside', stageH: 0.65, rampL: 4.5, floorX: 11.5, floorZ: 10, floorAngle: 0, tables: [] };
}
const ready = venue => (venue === 'espejos' ? E().ready() : Promise.resolve());
// Caminar y recorrido interior (vista del cliente): sólo el salón medido los ofrece.
const walk = s => (isE(s) ? E().walk(s) : null);
const tour = s => (isE(s) ? E().tour(s) : []);
const inside = (s, x, y, z) => (isE(s) ? E().inside(s, x, y, z) : true);
window.JCHVenues = { names, metrics, surface, upperAt, obstacles, views, walk, tour, inside, optionDefs, normalizeOptions, defaults, ready, get photos() { return E() ? E().photos : {}; }, buildEspejos: c => E().build(c) };
})();
