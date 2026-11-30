/* JCH 3D · Salón de los Espejos — reconstrucción medida.
 *
 * Geometría levantada por fotogrametría del video «salón completo.mp4» (598 fotogramas,
 * 42 mil puntos) y escalada con la rejilla de loseta de 33.3 cm (verificada con la mesa
 * redonda de 1.50 m y las sillas Tiffany). Niveles en metros, 0 = alfombra/pista:
 *   alfombra 0 · pista de madera +0.03 · loseta y acceso +0.42 · plataformas/escenario +0.54
 *   · mezanine +2.72.
 *
 * Ejes del modelo (el modelo se dibuja con scale.z = -1, igual que Salón Encanto):
 *   x → de los ventanales (poniente) hacia los espejos y el mezanine (oriente)
 *   z → de la entrada (sur) hacia el bar (norte)
 * `M(X, Z)` convierte las coordenadas del levantamiento (X hacia la entrada, Z hacia los
 * espejos, origen en la línea de columnas) a coordenadas del modelo.
 */
(() => {
'use strict';
const T = window.THREE;
const M = (X, Z) => [Z + 18.6, 20.6 - X];

/* ───────────────────────── niveles y planta ───────────────────────── */
const Y = { carpet: 0, wood: 0.03, tile: 0.42, plat: 0.54, mezz: 2.62, nookCeil: 2.4, platCeil: 3.1, hallCeil: 3.78, mezzCeil: 5.0 };
// plafón de la nave: sube desde las plataformas de ventanales (3.1 m) hacia el mezanine (~4.7 m)
const ceilY = x => 3.1 + Math.max(0, x - PLAT2_X) * 0.114;
const PLAT2_X = 10.45;                        // frente de la plataforma norte de ventanales
const W = 29.2, D = 39.2;
// muro oriente: casi recto hasta la escalera; el cuerpo del mezanine va esviajado ~8°
const eastX = z => (z < 17 ? 28.9 - 0.075 * z : 27.62 - 0.172 * (z - 17));
const parapetX = z => 27.16 - 0.12 * z;      // borde del mezanine / frente del nicho (medido con la nube de puntos y la cámara asomada al barandal)
const MZN = [23.31, 32.05];                   // esquina norte del mezanine sobre el muro de piedra
const TILE_X = 18.25;                         // borde poniente de la loseta (línea de columnas)
const WEST_X = 7.2;                           // ventanal poniente (tramo recto)
const STAIR_Z0 = 12.8, STAIR_Z1 = 16.9;        // escalera al mezanine (sube hacia el norte, pegada al muro oriente)
const MURAL_Z0 = 10.4;                        // inicio del mural de cerezos
const DOOR_Y = -0.55;                         // umbral de la puerta (la rampa de acceso sube 55 cm)

const P = {
  // contorno del salón
  w1: [WEST_X, 28.0], w2: [WEST_X, 10.9], s1: [21.75, 1.5], s2: [28.82, 1.0], ne: [25.24, 30.87],
  stoneEnd: [12.9, 38.45], redBack: [12.3, 36.5], barWallS: [11.1, 34.1], barWallN: [3.55, 38.5],
  tunnelW: [0.5, 33.4], barWinN: [1.6, 31.6],
  // escenario y plataformas
  stA: [10.45, 15.1], stB: [13.4, 10.3], stC: [11.82, 7.91],
  p1S: [23.2, 4.1],
  // pista y alfombras
  F: [15.84, 8.77], Tc: [TILE_X, 12.6], tileS: [23.9, 9.1], G: [21.47, 5.23],
  // zona norte
  K: [TILE_X, 31.2], Kn: [21.9, 33.0], stepE: [14.6, 31.2], redS: [10.3, 32.9],
  // acceso: pie de la rampa blanca y rampa alfombrada de la puerta
  R: [22.27, 6.5],
};
const POLY = {
  hall: [P.w1, P.w2, P.s1, P.s2, [eastX(STAIR_Z1), STAIR_Z1], P.ne, P.stoneEnd, P.redBack, P.barWallS, P.barWallN, P.tunnelW, P.barWinN],
  stage: [[WEST_X, 17.2], [PLAT2_X, 17.2], P.stA, P.stB, P.stC, P.w2],
  plat1: [P.stB, P.p1S, P.s1, P.stC],
  plat2: [[WEST_X, 17.2], [PLAT2_X, 17.2], [PLAT2_X, 28.0], P.w1],
  north: [P.w1, [PLAT2_X, 28.0], [PLAT2_X, 31.9], [14.6, 31.9], [14.6, 32.4], P.redS, P.barWallS, P.barWallN, P.tunnelW, P.barWinN],
  red: [[14.6, 32.4], [TILE_X, 32.4], P.K, P.Kn, P.stoneEnd, P.redBack, P.redS],
  redRamp: [P.stepE, P.K, [TILE_X, 32.4], [14.6, 32.4]],
  dance: [[PLAT2_X, 20.9], [TILE_X, 20.9], P.Tc, P.F, P.stB, P.stA, [PLAT2_X, 17.2]],
  carpetA: [P.Tc, P.tileS, P.G, P.F],
  carpetB: [[PLAT2_X, 20.9], [TILE_X, 20.9], P.K, P.stepE, [14.6, 31.0], [PLAT2_X, 31.0]],
  tile: [P.K, P.Tc, P.tileS, [eastX(9.1), 9.1], P.ne, P.Kn],
  whiteRamp: [P.tileS, [eastX(9.1), 9.1], [eastX(6.5), 6.5], P.R],
  access: [P.R, P.G, P.p1S, P.s1, P.s2, [eastX(6.5), 6.5]],
  entryRamp: [[24.5, 1.25], [26.9, 1.1], [26.6, 5.4], [24.2, 5.4]],
  mezz: [[parapetX(STAIR_Z1), STAIR_Z1], [eastX(STAIR_Z1), STAIR_Z1], [25.24, 30.87], MZN],
};
// Tarima blanca del escenario: 4.55 m de frente con celosía y tres medallones, desde la esquina norte (stA) hacia stB.
const ST_LEN = 4.55;
const ST0 = (() => { const L = Math.hypot(P.stB[0] - P.stA[0], P.stB[1] - P.stA[1]); return [P.stA[0] + (P.stB[0] - P.stA[0]) * ST_LEN / L, P.stA[1] + (P.stB[1] - P.stA[1]) * ST_LEN / L]; })();
const COLS_Z = [13.4, 17.6, 21.9, 26.0, 30.2];           // columnas de espejo en el borde de loseta
const NOOK_COLS_Z = [18.4, 21.3, 24.2, 27.1, 30.0];
const nookColX = z => parapetX(z) + 0.18;  // columnas del frente del nicho
const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const along = (a, b, d) => { const L = Math.hypot(b[0] - a[0], b[1] - a[1]); return lerp(a, b, d / L); };
const dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
const normal = (a, b) => { const L = dist(a, b); return [-(b[1] - a[1]) / L, (b[0] - a[0]) / L]; };
const shift = (p, n, d) => [p[0] + n[0] * d, p[1] + n[1] * d];
const inward = (a, b, poly, d = 0.3) => { const n = normal(a, b); return inPoly(poly, ...shift(lerp(a, b, .5), n, d)) ? n : [-n[0], -n[1]]; };
const STAGE_IN = inward(P.stA, ST0, POLY.stage, 0.4), P1_IN = inward(P.stB, P.p1S, POLY.plat1);
// columnas blancas: frente de la plataforma norte (la de 19.7 cierra el hueco de la mesa principal) y frente de la plataforma 1
const PLAT2_COLS_Z = [19.7, 23.1, 27.0], PLAT2_COL_X = PLAT2_X - 0.15;
const PLAT1_COLS = [4.0, 8.1].map(d => shift(along(P.stB, P.p1S, d), P1_IN, 0.15));
const STAGE_COLS = [[P.stA[0] - 0.1, P.stA[1] - 0.1], [ST0[0] - 0.12, ST0[1] - 0.08]];
/* Riel de cortinas vino al frente de las plataformas: tres tramos (opciones cortinaIzq, cortinas, cortinaDer).
 * Cada tramo es una polilínea entre dos columnas; recogido = un paño fruncido junto a cada columna, extendido = cerrado. */
const CURTAINS = (() => {
  const meet = (p, u, q, v) => { const c = u[0] * v[1] - u[1] * v[0], t = ((q[0] - p[0]) * v[1] - (q[1] - p[1]) * v[0]) / c; return [p[0] + u[0] * t, p[1] + u[1] * t]; };
  const a = shift(P.stA, STAGE_IN, 0.1), b = shift(ST0, STAGE_IN, 0.1), c4 = shift(along(P.stB, P.p1S, 4.0), P1_IN, 0.1);
  const corner = meet(b, [P.stB[0] - P.stA[0], P.stB[1] - P.stA[1]], c4, [P.p1S[0] - P.stB[0], P.p1S[1] - P.stB[1]]), xr = PLAT2_X - 0.31;
  return [
    { key: 'cortinaIzq', pts: [b, corner, c4], gap: 0.2, w: 0.55 },
    { key: 'cortinas', pts: [a, b], gap: 0.2, w: 0.4 },
    { key: 'cortinaDer', pts: [[xr, STAGE_COLS[0][1]], [xr, PLAT2_COLS_Z[0]]], gap: 0.15, w: 0.34, wave: 0.04 },   // ondas suaves: junto al canto de la mesa principal (mantel a x ≈ 10.07) la tela no puede tocarla
  ];
})();

function inPoly(pts, x, z) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, zi] = pts[i], [xj, zj] = pts[j];
    if ((zi > z) !== (zj > z) && x < (xj - xi) * (z - zi) / (zj - zi) + xi) inside = !inside;
  }
  return inside;
}
const upperAt = (s, x, z) => inPoly(POLY.mezz, x, z);
function surface(s, x, z, piso = 0) {
  if (piso === 1 && inPoly(POLY.mezz, x, z)) return Y.mezz;
  if (inPoly(POLY.stage, x, z) || inPoly(POLY.plat1, x, z) || inPoly(POLY.plat2, x, z) || inPoly(POLY.north, x, z)) return Y.plat;
  if (inPoly(POLY.redRamp, x, z)) return Y.tile * Math.max(0, Math.min(1, (x - 14.6) / (TILE_X - 14.6)));   // rampa roja
  if (inPoly(POLY.tile, x, z) || inPoly(POLY.red, x, z)) return Y.tile;
  if (inPoly(POLY.whiteRamp, x, z)) return Y.tile * Math.max(0, Math.min(1, (z - 6.5) / 2.6));              // rampa blanca hacia la loseta
  if (inPoly(POLY.entryRamp, x, z)) return DOOR_Y * Math.max(0, Math.min(1, (5.4 - z) / 4.2));              // rampa de la puerta
  if (inPoly(POLY.dance, x, z)) return Y.wood;
  return Y.carpet;
}
const metrics = () => ({ W, D, minX: 0, entryX: 25.4, floorW: 7.8, floorD: 10.5, estimated: false, fixedFloor: true, hasUpper: true });

let obstacleCache = null;
function obstacles() {
  if (obstacleCache) return obstacleCache;
  const out = [], step = 0.5;
  // Fuera del contorno (muros esviajados) → franjas por filas de 0.5 m.
  const strips = (poly, piso, label) => {
    let open = new Map();
    for (let z = 0; z < D; z += step) {
      const zc = z + step / 2, runs = []; let x0 = null;
      for (let x = 0; x <= W + 1e-6; x += 0.25) {
        const out_ = !inPoly(poly, x + 0.125, zc);
        if (out_ && x0 === null) x0 = x; if (!out_ && x0 !== null) { runs.push([x0, x]); x0 = null; }
      }
      if (x0 !== null) runs.push([x0, W]);
      const next = new Map();
      for (const [a, b] of runs) {
        const key = a.toFixed(2) + '|' + b.toFixed(2), prev = open.get(key);
        if (prev) { prev.z2 = z + step; next.set(key, prev); } else { const r = { x1: a, z1: z, x2: b, z2: z + step, label }; if (piso) r.piso = piso; out.push(r); next.set(key, r); }
      }
      open = next;
    }
  };
  strips(POLY.hall, 0, 'muro del salón');
  strips(POLY.mezz, 1, 'borde del mezanine');
  const box = (x, z, r, label) => out.push({ x1: x - r, z1: z - r, x2: x + r, z2: z + r, label });
  for (const z of COLS_Z) box(TILE_X - 0.16, z, 0.2, 'columna');
  for (const z of NOOK_COLS_Z) box(nookColX(z), z, 0.2, 'columna del nicho');
  for (const z of PLAT2_COLS_Z) box(PLAT2_COL_X, z, 0.16, 'columna');
  for (const p of PLAT1_COLS) box(p[0], p[1], 0.16, 'columna');
  box(24.28, 9.47, 0.16, 'columna'); for (const p of STAGE_COLS) box(p[0], p[1], 0.16, 'columna del escenario');
  for (let z = STAIR_Z0 - 0.2; z < STAIR_Z1; z += 0.5) out.push({ x1: eastX(z) - 1.5, z1: z, x2: eastX(z), z2: z + 0.5, label: 'escalera al mezanine' });
  // nicho: muro de espejos del fondo
  for (let z = STAIR_Z1; z < 30.7; z += 0.5) out.push({ x1: eastX(z) - 0.42, z1: z, x2: eastX(z), z2: z + 0.5, label: 'muro de espejos' });
  // barra
  out.push({ x1: 5.2, z1: 34.6, x2: 10.2, z2: 37.7, label: 'barra' });
  obstacleCache = out; return out;
}

const optionDefs = () => [
  { key: 'cortinaIzq', label: 'Cortinas a la izquierda del escenario', type: 'select', values: [['recogidas', 'Recogidas'], ['extendidas', 'Extendidas']], default: 'recogidas', help: 'Tramo de la plataforma de la entrada, de la columna del escenario a la primera columna blanca.' },
  { key: 'cortinas', label: 'Cortinas del escenario', type: 'select', values: [['recogidas', 'Recogidas'], ['extendidas', 'Extendidas']], default: 'recogidas', help: 'Las cortinas vino de la boca del escenario, recogidas a los lados o cerrando el frente.' },
  { key: 'cortinaDer', label: 'Cortinas de la mesa principal', type: 'select', values: [['recogidas', 'Recogidas'], ['extendidas', 'Extendidas']], default: 'recogidas', help: 'Tramo del hueco de la mesa principal, junto al escenario.' },
  { key: 'visillos', label: 'Cortinas blancas de ventanales', type: 'select', values: [['amarradas', 'Amarradas'], ['sueltas', 'Sueltas'], ['sin', 'Sin cortinas']], default: 'amarradas' },
  { key: 'mezanine', label: 'Mezanine', type: 'select', values: [['normal', 'Normal'], ['transparente', 'Transparente (ver el nicho)']], default: 'normal', help: 'Vuélvelo transparente para acomodar los juegos del nicho desde la vista de planta.' },
];
function normalizeOptions(o) {
  const out = {}; o = o && typeof o === 'object' ? o : {};
  for (const d of optionDefs()) out[d.key] = d.values.some(v => v[0] === o[d.key]) ? o[d.key] : d.default;
  return out;
}
const defaults = () => ({ version: 1, venue: 'espejos', extent: 'inside', stageH: Y.plat, rampL: 4.5, floorX: 14.2, floorZ: 15.4, floorAngle: 0, tables: [] });

function views(state) {
  const v = (id, label, position, target, icon) => ({ id, label, position, target, icon });
  const list = [
    v('general', 'Vista general', [31, 15, 4], [15.5, 0.5, 21], 'cube'),
    v('entrada', 'Entrada', [26.2, 2.1, 3.0], [19, 1.0, 16], 'door'),
    v('pista', 'Pista de baile', [17.5, 2.3, 15.6], [10.8, 0.9, 14.6], 'dance'),
    v('escenario', 'Escenario y DJ', [16.2, 2.0, 16.8], [9.6, 1.3, 12.6], 'music'),
    v('principal', 'Mesa principal', [15.8, 2.4, 17.6], [9.55, 1.6, 17.4], 'star'),
    v('dulces', 'Mesa de dulces y pastel', [21.2, 2.0, 11.0], [17.6, 0.9, 7.6], 'cake'),
    v('fotos', 'Cabina de fotos', [20.8, 2.2, 8.2], [18.6, 1.6, 4.4], 'camera'),
    v('juegos', 'Juegos', [21.6, 2.7, 22.2], [25.3, 0.6, 23.0], 'game'),
    v('bar', 'Bar', [11.6, 2.2, 28.6], [6.4, 1.4, 34.6], 'glass'),
    v('mezanine', 'Desde el mezanine', [25.2, 4.4, 27.4], [13, 0.4, 19], 'up'),
    v('mesas', 'Zona de mesas', [22.6, 3.4, 30.2], [20.4, 0.6, 21], 'table'),
  ];
  // Si hay objetos colocados, apunta las vistas a su posición real.
  const find = type => (state && state.props || []).find(p => p.type === type);
  const aim = (id, type, back = 4.2, h = 1.9, cx = 16, cz = 20) => {
    const p = find(type), e = list.find(x => x.id === id); if (!p || !e) return;
    const y = surface(state, p.x, p.z, p.piso || 0), dx = cx - p.x, dz = cz - p.z, L = Math.hypot(dx, dz) || 1;
    e.target = [p.x, y + 1.0, p.z]; e.position = [p.x + dx / L * back, y + h, p.z + dz / L * back];
  };
  aim('dulces', 'mesa-dulces'); aim('fotos', 'photobooth-tv', 4.6, 2.0, 14.5, 15); aim('escenario', 'dj-completo', 6.2, 2.1);
  const main = (state && state.tables || []).find(t => t.principal);
  if (main) { const e = list.find(x => x.id === 'principal'), y = surface(state, main.x, main.z, main.piso || 0); e.target = [main.x, y + 1.1, main.z]; e.position = [main.x + 6.2, y + 1.9, main.z + 0.4]; }
  return list;
}

/* ───────────────────────── caminar y recorrido (visor) ─────────────────────────
 * Contrato con el visor: walk(layout) → { eye, start, height(x,z,y), blocked(x,z,y,r) }, tour(layout) → paradas,
 * inside(layout,x,y,z) → si el punto está dentro del volumen del salón. Todo en coordenadas del modelo. */
const EYE = 1.62, TOUR_H = 2.3;
const STAIR_N = 13, STAIR_W = 1.3, stairRun = (STAIR_Z1 - STAIR_Z0) / (STAIR_N - 1), stairH = (Y.mezz - Y.tile) / STAIR_N;
const stairX0 = z => eastX(z) - 0.05 - STAIR_W;
const inStair = (x, z) => z >= STAIR_Z0 && z <= STAIR_Z1 && x >= stairX0(z) && x <= eastX(z) - 0.05;
const stairY = z => Y.tile + stairH * (Math.min(STAIR_N - 2, Math.max(0, Math.floor((z - STAIR_Z0) / stairRun))) + 1);
// escalones de plataformas: arista superior a→b y dirección en que bajan (3 peraltes de 18 cm, huella de 30 cm)
const PSTEPS = [[[PLAT2_X, 20.7], [PLAT2_X, 22.2], [1, 0]], [along(P.stB, P.p1S, 4.6), along(P.stB, P.p1S, 5.9), [-P1_IN[0], -P1_IN[1]]], [[PLAT2_X, 31.9], [14.6, 31.9], [0, -1]]];
const PLAT_ZONES = [POLY.stage, POLY.plat1, POLY.plat2, POLY.north, POLY.red, POLY.redRamp];
const ceilAt = (x, z) => (PLAT_ZONES.some(p => inPoly(p, x, z)) ? Y.platCeil : Math.min(ceilY(x), Y.mezzCeil));
function segDist(x, z, a, b) {
  const dx = b[0] - a[0], dz = b[1] - a[1], t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz)));
  return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t);
}
const edgeDist = (pts, x, z) => { let d = Infinity; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) d = Math.min(d, segDist(x, z, pts[j], pts[i])); return d; };
/** Altura del piso bajo un caminante con pies cerca de y: la superficie más alta que no supere y + 0.6. */
function walkHeight(s, x, z, y) {
  const c = [surface(s, x, z, 0)];
  for (const [a, b, n] of PSTEPS) { const L = dist(a, b), u = [(b[0] - a[0]) / L, (b[1] - a[1]) / L], t = (x - a[0]) * u[0] + (z - a[1]) * u[1], d = (x - a[0]) * n[0] + (z - a[1]) * n[1];
    if (t >= 0 && t <= L && d > 0 && d < 0.6) c.push(Y.plat - 0.18 * (Math.floor(d / 0.3) + 1)); }
  if (inStair(x, z)) c.push(stairY(z));
  if (inPoly(POLY.mezz, x, z)) c.push(Y.mezz);
  const ok = c.filter(h => h <= y + 0.6);
  return ok.length ? Math.max(...ok) : Math.min(...c);
}
let wallCache = null;
function walkWalls() {   // [a, b, medio grueso, nivel: 0 piso · 1 mezanine · 2 ambos]
  if (wallCache) return wallCache;
  const jx = z => eastX(z) - 0.99, ra = along(P.stB, P.p1S, 4.6), rb = along(P.stB, P.p1S, 5.9), dn = [-P1_IN[0], -P1_IN[1]];
  wallCache = {
    segs: [
      [[stairX0(STAIR_Z0), STAIR_Z0], [stairX0(STAIR_Z1), STAIR_Z1], 0.06, 2],                       // costado de la escalera
      [[parapetX(STAIR_Z1), STAIR_Z1], [eastX(STAIR_Z1) - 1.4, STAIR_Z1], 0.06, 2],                  // espejo lateral / pretil sur del mezanine
      [[jx(1.0), 1.0], [jx(MURAL_Z0), MURAL_Z0], 0.03, 0], [[jx(MURAL_Z0), MURAL_Z0], [eastX(MURAL_Z0), MURAL_Z0], 0.05, 0],   // jardinera y muro de espejitos
      [P.redS, P.redBack, 0.05, 0], [[12.55, 37.2], [13.6, 38.0], 0.05, 0],                         // biombos rojos
      [[14.6, 31.0], [14.6, 32.4], 0.03, 0],                                                         // costado de los escalones del bar
      [[PLAT2_X, 20.66], [PLAT2_X + 0.62, 20.66], 0.06, 0], [[PLAT2_X, 22.24], [PLAT2_X + 0.62, 22.24], 0.06, 0],   // barandales
      [ra, shift(ra, dn, 0.62), 0.06, 0], [rb, shift(rb, dn, 0.62), 0.06, 0],
      [[parapetX(28.5) + 0.1, 28.5], [parapetX(31.3) + 0.1, 31.3], 0.31, 0],                        // barra de tronco del nicho
    ],
    posts: [...[1.5, 3.2, 5.0].map(d => along(P.Tc, P.tileS, d)), ...[15.5, 19.8, 24.0, 28.1].map(z => [TILE_X - 0.08, z])],
    boxes: obstacles().filter(o => !o.piso && o.label !== 'muro del salón' && o.label !== 'escalera al mezanine'),
  };
  return wallCache;
}
const RING = Array.from({ length: 8 }, (_, i) => [Math.cos(i * Math.PI / 4), Math.sin(i * Math.PI / 4)]);
function walkBlocked(s, x, z, y, r = 0.3) {
  const upper = y > Y.mezz - 0.4, W_ = walkWalls(), opt = normalizeOptions(s && s.venueOptions);
  for (const [cx, cz] of [[0, 0], ...RING]) { const px = x + cx * r, pz = z + cz * r;
    if (upper ? !inPoly(POLY.mezz, px, pz) && !inStair(px, pz) : !inPoly(POLY.hall, px, pz)) return true; }
  for (const [a, b, th, lv] of W_.segs) if ((lv === 2 || lv === (upper ? 1 : 0)) && segDist(x, z, a, b) < r + th) return true;
  if (upper) return false;
  if (inStair(x, z) && y + 0.6 < stairY(z)) return true;                                   // bajo la escalera
  for (const o of W_.boxes) if (x > o.x1 - r && x < o.x2 + r && z > o.z1 - r && z < o.z2 + r) return true;
  for (const p of W_.posts) if (Math.hypot(x - p[0], z - p[1]) < r + 0.08) return true;
  for (const c of CURTAINS) if (opt[c.key] === 'extendidas') for (let i = 0; i < c.pts.length - 1; i++) if (segDist(x, z, c.pts[i], c.pts[i + 1]) < r + 0.06) return true;
  return false;
}
function inside(s, x, y, z) {
  if (!inPoly(POLY.hall, x, z) || edgeDist(POLY.hall, x, z) < 0.15) return false;
  if (z < MURAL_Z0 && x > eastX(z) - 0.55) return false;                                     // tras el muro de espejitos
  if (y < surface(s, x, z, 0) + 0.05) return false;
  if (inPoly(POLY.mezz, x, z)) return y < Y.nookCeil - 0.1 || (y > Y.mezz + 0.05 && y < Y.mezzCeil - 0.1);
  if (inStair(x, z) && y < stairY(z) + 0.05) return false;
  return y < ceilAt(x, z) - 0.1;
}
const START = [25.7, 2.2], START_LOOK = [21, 1.3, 11];
const walk = s => ({
  eye: EYE,
  start: { position: [START[0], surface(s, START[0], START[1], 0) + EYE, START[1]], look: START_LOOK.slice() },
  height: (x, z, y) => walkHeight(s, x, z, y),
  blocked: (x, z, y, r = 0.3) => walkBlocked(s, x, z, y, r),
});
/** Recorrido por dentro: paradas a ~2.3 m sobre el piso (la entrada a altura de ojos). Cada tramo recto entre paradas
 * está comprobado dentro del salón y sin cruzar muros ni columnas. `look` apunta a los objetos reales si existen. */
function tourBase(s) {
  const find = t => (s && s.props || []).find(p => p.type === t), fl = (x, z) => surface(s, x, z, 0);
  const at = (p, dy, fb) => (p ? [p.x, surface(s, p.x, p.z, p.piso || 0) + dy, p.z] : fb);
  const main = (s && s.tables || []).find(t => t.principal), fut = find('futbolito'), hoc = find('hockey');
  const games = fut && hoc ? [(fut.x + hoc.x) / 2, Y.tile + 0.9, (fut.z + hoc.z) / 2] : at(fut || hoc, 0.9, [25.3, 1.3, 23.0]);
  const st = (label, x, z, look, pause = 1.5, h = TOUR_H) => ({ position: [x, fl(x, z) + h, z], look, label, pause });
  return [
    st('Entrada', START[0], START[1], START_LOOK.slice(), 1.5, EYE),
    st('Mesa de dulces', 24.4, 5.4, at(find('mesa-dulces'), 0.9, [21.3, 0.9, 6.7])),
    st('Cabina de fotos', 23.6, 7.8, at(find('photobooth-tv'), 1.4, [20.6, 1.9, 4.0])),
    st('Pista de baile', 17.0, 12.0, [12.5, 0.5, 15.5], 1.2),
    st('Escenario y DJ', 15.2, 14.0, at(find('dj-completo'), 1.2, [10.8, 1.7, 12.65]), 1.8),
    st('Mesa principal', 14.6, 17.6, main ? [main.x, fl(main.x, main.z) + 1.1, main.z] : [9.55, 1.6, 17.4], 2),
    st('Mesas de la alfombra', 14.4, 20.6, [14.4, 0.7, 25.3]),
    st('Barra y zona roja', 15.6, 31.4, [7.2, 1.5, 35.4], 1.8),
    st('Mesas de la loseta', 21.0, 31.8, [21.2, 0.8, 21.5]),
    st('Juegos del nicho', 21.8, 22.6, games, 1.6),
    st('Escalera y mural de cerezos', 22.6, 12.4, [27.0, 1.6, 13.6], 1.6),
    st('Vista del salón', 24.8, 6.0, [15, 1.0, 24], 2.5, 2.6),
  ];
}

/* Huellas de lo colocado por el usuario (mesas con sillas y objetos no planos, en planta). `h` = altura del objeto. */
function tourObstacles(s) {
  const out = [], M = window.JCHModel, P_ = window.JCHProps, rot = (l, x, z, ang) => { const a = (ang || 0) * Math.PI / 180; return l.map(q => [x + Math.cos(a) * q.x + Math.sin(a) * q.z, z - Math.sin(a) * q.x + Math.cos(a) * q.z]); };
  for (const t0 of (s && s.tables) || []) {
    if ((t0.piso || 0) > 0) continue;
    let poly; try { const t = M && M.normalizeTable ? M.normalizeTable(t0) : t0; poly = rot(M.tableHull(t), t.x, t.z, t.angle); } catch { const r = (t0.shape === 'round' ? (t0.w || 1.5) / 2 : Math.hypot(t0.w || 1.5, t0.d || 1) / 2) + 0.6; poly = rot([{ x: -r, z: -r }, { x: r, z: -r }, { x: r, z: r }, { x: -r, z: r }], t0.x, t0.z, 0); }
    out.push({ poly, h: 0.8 });
  }
  for (const o of (s && s.props) || []) {
    const def = P_ && P_.byId && P_.byId(o.type); if (!def || (o.piso || 0) > 0) continue;
    const f = P_.footprint(o); if (f.flat) continue;
    out.push({ poly: rot([{ x: -f.w / 2, z: -f.d / 2 }, { x: f.w / 2, z: -f.d / 2 }, { x: f.w / 2, z: f.d / 2 }, { x: -f.w / 2, z: f.d / 2 }], o.x, o.z, o.angle), h: f.h });
  }
  return out;
}
const TOUR_CLEAR = 1.3, TOUR_VIEW = 2.5, TOUR_TALL = 0.35;   // «alto» = llega a menos de 35 cm bajo la cámara (tapa la vista aunque la cámara lo supere)
/** Recorrido ajustado a lo colocado: aparta las paradas de huellas y de objetos altos (≥ 1.3 m), asegura vista despejada hacia su `look`
 * (no cruza un objeto alto a menos de 2.5 m; el objeto observado se exceptúa) e inserta puntos intermedios que rodeen tramos que pasen cerca. */
function tour(s) {
  const base = tourBase(s), obs = tourObstacles(s), fl = (x, z) => surface(s, x, z, 0);
  if (!obs.length) return base;
  const pt = (x, z, ch) => obs.every(o => {
    if (inPoly(o.poly, x, z)) return false;
    return !(o.h >= Math.min(ch, TOUR_H) - TOUR_TALL && edgeDist(o.poly, x, z) < TOUR_CLEAR);
  }) && inside(s, x, fl(x, z) + ch, z) && !walkBlocked(s, x, z, fl(x, z), 0.4);
  const view = (x, z, ch, look) => {
    const dx = look[0] - x, dz = look[2] - z, len = Math.hypot(dx, dz); if (len < 1e-6) return true;
    return obs.every(o => {
      if (o.h < Math.min(ch, TOUR_H) - TOUR_TALL || inPoly(o.poly, look[0], look[2]) || edgeDist(o.poly, look[0], look[2]) < 0.3) return true;
      for (let d = 0; d <= Math.min(TOUR_VIEW, len); d += 0.1) if (inPoly(o.poly, x + dx / len * d, z + dz / len * d)) return false;
      return true;
    });
  };
  const bad = (a, b, ca, cb) => {            // primer punto del tramo a→b que no cumple, o null
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = Math.max(1, Math.ceil(L / 0.25)), ch = Math.min(ca, cb);
    for (let k = 0; k <= n; k++) { const x = a[0] + (b[0] - a[0]) * k / n, z = a[1] + (b[1] - a[1]) * k / n; if (!pt(x, z, ch)) return [x, z]; }
    return null;
  };
  const ring = (x, z, test, maxR = 6) => {   // punto libre más cercano a (x,z) que pase `test`
    for (let r = 0.25; r <= maxR; r += 0.25) for (let i = 0, N = Math.max(8, Math.round(r * 16)); i < N; i++) { const q = [x + Math.cos(i / N * 2 * Math.PI) * r, z + Math.sin(i / N * 2 * Math.PI) * r]; if (test(q)) return q; }
    return null;
  };
  const stops = base.map(b => ({ ...b, position: b.position.slice() }));
  for (const st of stops) {
    const ch = st.position[1] - fl(st.position[0], st.position[2]), ok = q => pt(q[0], q[1], ch) && view(q[0], q[1], ch, st.look);
    if (ok([st.position[0], st.position[2]])) continue;
    const q = ring(st.position[0], st.position[2], ok); if (q) st.position = [q[0], fl(q[0], q[1]) + ch, q[1]];
  }
  const route = (a, b, ca, cb, depth) => {   // puntos intermedios (planta) que rodeen el tramo, o null si no se logra
    const q = bad(a, b, ca, cb); if (!q) return [];
    // A* sobre una malla de 0.5 m con nodos libres; luego se estira el camino (sólo quedan los puntos necesarios)
    const ch = Math.min(ca, cb), G = 0.5, key = (i, k) => i * 4096 + k, okN = new Map(), free = (i, k) => { const id = key(i, k); if (!okN.has(id)) okN.set(id, pt(i * G, k * G, ch)); return okN.get(id); };
    const near = p => { let best = null, bd = 1e9; for (let i = Math.round(p[0] / G) - 3; i <= Math.round(p[0] / G) + 3; i++) for (let k = Math.round(p[1] / G) - 3; k <= Math.round(p[1] / G) + 3; k++) { const d = Math.hypot(i * G - p[0], k * G - p[1]); if (d < bd && free(i, k) && !bad(p, [i * G, k * G], ch, ch)) { bd = d; best = [i, k]; } } return best; };
    const s0 = near(a), g0 = near(b); if (!s0 || !g0) return null;
    const gs = new Map([[key(...s0), 0]]), prev = new Map(), open = [[Math.hypot(...s0.map((v, n) => v - g0[n])) * G, s0]], done = new Set();
    let goal = false;
    for (let it = 0; open.length && it < 6000; it++) {
      open.sort((u, v) => v[0] - u[0]); const [, [i, k]] = open.pop(), id = key(i, k); if (done.has(id)) continue; done.add(id);
      if (i === g0[0] && k === g0[1]) { goal = true; break; }
      for (const [di, dk] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const ni = i + di, nk = k + dk, nid = key(ni, nk); if (done.has(nid) || !free(ni, nk)) continue;
        const g = gs.get(id) + Math.hypot(di, dk) * G; if (gs.has(nid) && gs.get(nid) <= g) continue;
        gs.set(nid, g); prev.set(nid, [i, k]); open.push([g + Math.hypot(ni - g0[0], nk - g0[1]) * G, [ni, nk]]);
      }
    }
    if (!goal) return null;
    const path = []; for (let c = g0; c; c = prev.get(key(...c))) path.unshift([c[0] * G, c[1] * G]);
    const pts = [a, ...path, b], out = []; let cur = 0;
    while (cur < pts.length - 1) { let nx = pts.length - 1; while (nx > cur + 1 && bad(pts[cur], pts[nx], ch, ch)) nx--; if (nx < pts.length - 1) out.push(pts[nx]); cur = nx; }
    return out;
  };
  const res = [];
  stops.forEach((st, i) => {
    res.push(st); const nx = stops[i + 1]; if (!nx) return;
    const A = [st.position[0], st.position[2]], B = [nx.position[0], nx.position[2]], ca = st.position[1] - fl(A[0], A[1]), cb = nx.position[1] - fl(B[0], B[1]);
    const via = route(A, B, ca, cb, 0) || [];   // los puntos intermedios miran hacia donde avanzan (la vista siguiente queda sobre el tramo ya despejado)
    via.forEach((c, k) => { const n2 = via[k + 1] || B; res.push({ position: [c[0], fl(c[0], c[1]) + TOUR_H, c[1]], look: [n2[0], fl(n2[0], n2[1]) + 1.4, n2[1]], label: '', pause: 0 }); });
  });
  return res;
}

/* ───────────────────────── texturas ───────────────────────── */
const photos = {};
let pending;
function ready() {
  if (!pending) {
    const files = { cerezos: 'espejos-cerezos.jpg', madera: 'espejos-madera.jpg', piedra: 'espejos-piedra.jpg', tunel: 'espejos-tunel.jpg', logo: 'jch-logo.png', celosia: 'celosia.png' };
    pending = Promise.all(Object.entries(files).map(([k, f]) => new Promise((resolve, reject) => {
      const map = new T.Texture(); map.colorSpace = k === 'celosia' ? T.NoColorSpace : T.SRGBColorSpace; map.anisotropy = 4; map.userData.shared = true; photos[k] = map;
      const img = new Image();
      img.onload = () => { map.image = img; map.needsUpdate = true; if (k === 'logo') refreshMedallion(); resolve(); };
      img.onerror = () => reject(Error('No se pudo cargar una textura del Salón de los Espejos'));
      img.src = '/assets/textures/' + f;
    }))).then(() => undefined);
  }
  return pending;
}
const canvasCache = new Map();
function canvasTex(key, w, h, draw, repeat = true) {
  if (!canvasCache.has(key)) {
    const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; t.userData.shared = true;
    if (repeat) t.wrapS = t.wrapT = T.RepeatWrapping;
    canvasCache.set(key, t);
  }
  return canvasCache.get(key);
}
/* Medallón de bronce con el emblema (jch-logo.png). Mientras el logo carga es un disco de bronce liso;
 * al cargar, ready() lo redibuja sobre el mismo lienzo (todas las mallas comparten esa textura). */
function drawMedallion(g, w) {
  g.clearRect(0, 0, w, w); const gr = g.createRadialGradient(128, 128, 20, 128, 128, 128); gr.addColorStop(0, '#4a3d2e'); gr.addColorStop(1, '#1c1712');
  g.fillStyle = gr; g.beginPath(); g.arc(128, 128, 126, 0, 7); g.fill(); g.strokeStyle = '#7a6645'; g.lineWidth = 6;
  for (const r of [118, 104]) { g.beginPath(); g.arc(128, 128, r, 0, 7); g.stroke(); }
  const img = photos.logo && photos.logo.image;
  if (img && img.complete && img.naturalWidth) { const c = document.createElement('canvas'); c.width = c.height = 176; const q = c.getContext('2d'); q.drawImage(img, 0, 0, 176, 176); q.globalCompositeOperation = 'source-in'; q.fillStyle = '#c2a468'; q.fillRect(0, 0, 176, 176);
    g.save(); g.translate(w, 0); g.scale(-1, 1); g.drawImage(c, 40, 40); g.restore(); }   // volteado: el modelo se dibuja con scale.z = -1
  else { const gb = g.createRadialGradient(118, 112, 8, 128, 128, 96); gb.addColorStop(0, '#8a7350'); gb.addColorStop(1, '#4e3f2c'); g.fillStyle = gb; g.beginPath(); g.arc(128, 128, 96, 0, 7); g.fill(); }
}
function refreshMedallion() {
  const t = canvasCache.get('medallion'); if (!t) return;
  drawMedallion(t.image.getContext('2d'), t.image.width); t.needsUpdate = true;
}
function rng(seed) { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; }
function speckle(g, w, h, n, colors, seed, size = 2) { const r = rng(seed); for (let i = 0; i < n; i++) { g.fillStyle = colors[(r() * colors.length) | 0]; g.fillRect(r() * w, r() * h, size, size); } }
const TEX = {
  // 3×3 losetas de 33.3 cm por textura (1 m)
  tile: () => canvasTex('tile', 768, 768, (g, w) => {
    const r = rng(5), n = 3, s = w / n;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) { const v = 228 + (r() * 12 | 0); g.fillStyle = `rgb(${v},${v - 1},${v - 6})`; g.fillRect(i * s, j * s, s, s); }
    speckle(g, w, w, 5000, ['rgba(120,116,104,.05)', 'rgba(255,255,255,.08)'], 9, 3);
    g.strokeStyle = '#6d6a62'; g.lineWidth = 7; for (let i = 0; i <= n; i++) { g.beginPath(); g.moveTo(i * s, 0); g.lineTo(i * s, w); g.stroke(); g.beginPath(); g.moveTo(0, i * s); g.lineTo(w, i * s); g.stroke(); }
  }),
  // duela laminada cerezo: 2 m × 2 m por textura
  wood: () => canvasTex('wood', 1024, 1024, (g, w) => {
    const r = rng(21), rows = 10, ph = w / rows, tones = ['#6f3d26', '#7a4329', '#82492c', '#693822', '#75402a', '#874d30'];
    for (let j = 0; j < rows; j++) { let x = -r() * 300; while (x < w) { const len = 380 + r() * 260; g.fillStyle = tones[(r() * tones.length) | 0]; g.fillRect(x, j * ph, len - 2, ph - 1.5); g.strokeStyle = 'rgba(60,25,10,.16)'; for (let k = 0; k < 7; k++) { const yy = j * ph + 6 + r() * (ph - 12); g.beginPath(); g.moveTo(x, yy); g.bezierCurveTo(x + len * .3, yy + r() * 6 - 3, x + len * .6, yy + r() * 6 - 3, x + len, yy); g.stroke(); } x += len; } }
    g.fillStyle = 'rgba(40,15,5,.35)'; for (let j = 0; j <= rows; j++) g.fillRect(0, j * ph - 1, w, 2);
  }),
  carpet: () => canvasTex('carpet', 256, 256, (g, w) => { g.fillStyle = '#39343d'; g.fillRect(0, 0, w, w); speckle(g, w, w, 9000, ['rgba(20,18,24,.5)', 'rgba(86,78,92,.35)', 'rgba(58,50,62,.5)'], 3); }),
  carpetGrey: () => canvasTex('carpetGrey', 256, 256, (g, w) => { g.fillStyle = '#4a4850'; g.fillRect(0, 0, w, w); speckle(g, w, w, 9000, ['rgba(30,29,34,.5)', 'rgba(104,100,112,.35)', 'rgba(66,62,72,.5)'], 4); }),
  red: () => canvasTex('redCarpet', 256, 256, (g, w) => { g.fillStyle = '#9c1238'; g.fillRect(0, 0, w, w); speckle(g, w, w, 9000, ['rgba(70,5,25,.45)', 'rgba(190,40,80,.3)', 'rgba(130,12,46,.5)'], 6); }),
  concrete: () => canvasTex('concrete', 256, 256, (g, w) => { g.fillStyle = '#e6e4de'; g.fillRect(0, 0, w, w); speckle(g, w, w, 5000, ['rgba(160,156,148,.12)', 'rgba(255,255,255,.2)'], 8, 3); }),
  stucco: () => canvasTex('stucco', 256, 256, (g, w) => { g.fillStyle = '#f1efe9'; g.fillRect(0, 0, w, w); speckle(g, w, w, 2600, ['rgba(170,166,158,.045)', 'rgba(255,255,255,.12)'], 12, 4); }),
  // frente del escenario: paneles blancos con líneas negras cruzadas (1 panel = 1.9 m)
  stage: () => canvasTex('stageFront', 512, 256, (g, w, h) => {
    g.fillStyle = '#f2f1ec'; g.fillRect(0, 0, w, h); g.strokeStyle = '#141414'; g.lineWidth = 15; g.lineCap = 'square';
    const L = [[0, 40, 512, 230], [0, 230, 512, 30], [60, 0, 220, 256], [300, 256, 470, 0], [0, 140, 200, 0], [330, 0, 512, 150], [140, 256, 400, 0]];
    for (const [a, b, c, d] of L) { g.beginPath(); g.moveTo(a, b); g.lineTo(c, d); g.stroke(); }
    g.lineWidth = 12; g.strokeRect(0, 0, w, h);
  }),
  // medallón de bronce con el emblema del salón (jch-logo.png, cargado en ready())
  medallion: () => canvasTex('medallion', 256, 256, drawMedallion, false),
  // vinil del desierto en la puerta
  door: () => canvasTex('doorDecal', 256, 512, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, '#f4c64a'); gr.addColorStop(.25, '#f08a3a'); gr.addColorStop(.48, '#b9456a'); gr.addColorStop(.62, '#4a5a8c'); gr.addColorStop(1, '#8fb9c8');
    g.fillStyle = gr; g.fillRect(0, 0, w, h); g.fillStyle = '#3a2538';
    const cactus = (x, y, s) => { g.fillRect(x - 5 * s, y - 90 * s, 10 * s, 90 * s); g.fillRect(x - 22 * s, y - 60 * s, 6 * s, 30 * s); g.fillRect(x - 22 * s, y - 36 * s, 20 * s, 6 * s); g.fillRect(x + 16 * s, y - 72 * s, 6 * s, 34 * s); g.fillRect(x + 2 * s, y - 44 * s, 20 * s, 6 * s); };
    cactus(60, 300, 1.5); cactus(170, 280, 1.9); cactus(120, 310, .9); g.fillStyle = 'rgba(210,235,240,.8)';
    const r = rng(4); for (let i = 0; i < 60; i++) { const x = r() * w, y = 400 + r() * 110; g.beginPath(); g.ellipse(x, y, 4, 22, r() - .5, 0, 7); g.fill(); }
  }, false),
  bars: () => canvasTex('smpte', 64, 64, g => { ['#c8c8c8', '#b9c93a', '#52c6c0', '#58c05a', '#c24ab2', '#c03a3a', '#3a46b8'].forEach((c, i) => { g.fillStyle = c; g.fillRect(i * 64 / 7, 0, 64 / 7 + 1, 64); }); }, false),
};

/* ───────────────────────── construcción ───────────────────────── */
function build(c) {
  const { s, model, roofGroup, dimGroup, label, dim, makeTable } = c;
  const opt = normalizeOptions(s.venueOptions);
  const venue = new T.Group(); venue.name = 'Salón de los Espejos'; model.add(venue);
  const roof = new T.Group(); roof.name = 'Techo'; roofGroup.add(roof);
  const std = (color, o = {}) => new T.MeshStandardMaterial({ color, roughness: 0.85, side: T.DoubleSide, ...o });
  const rep = (tex, rx, ry) => { const t = tex.clone(); t.needsUpdate = true; t.repeat.set(rx, ry); t.wrapS = t.wrapT = T.RepeatWrapping; return t; };

  const mt = {
    tile: std(0xffffff, { map: TEX.tile(), roughness: 0.22 }),
    wood: std(0xffffff, { map: TEX.wood(), roughness: 0.2 }),
    carpet: std(0xffffff, { map: TEX.carpet(), roughness: 1 }),
    carpetGrey: std(0xffffff, { map: TEX.carpetGrey(), roughness: 1 }),
    red: std(0xffffff, { map: TEX.red(), roughness: 1 }),
    concrete: std(0xffffff, { map: TEX.concrete(), roughness: 0.75 }),
    white: std(0xf3f2ec, { roughness: 0.8 }),
    stucco: std(0xffffff, { map: TEX.stucco(), roughness: 0.95 }),
    ceiling: std(0xf4f3ee, { roughness: 0.95, emissive: 0xe4e2da, emissiveIntensity: 0.62 }),
    dark: std(0x1f1e22, { roughness: 0.7 }),
    black: std(0x101011, { roughness: 0.45 }),
    band: std(0x2c2830, { roughness: 1 }),
    woodTrim: std(0xa8682e, { roughness: 0.45, emissive: 0x4a2a0c, emissiveIntensity: 0.16 }),
    woodDark: std(0x6a3f1f, { roughness: 0.4 }),
    log: std(0xffffff, { map: photos.madera, roughness: 0.3 }),
    stone: std(0xffffff, { map: photos.piedra, roughness: 0.95 }),
    post: std(0x9a6a3a, { roughness: 0.6 }),
    frame: std(0xf2f2ee, { roughness: 0.55, metalness: 0.1 }),
    glass: std(0xbfdce6, { transparent: true, opacity: 0.16, roughness: 0.08, metalness: 0.1, depthWrite: false }),
    sheer: std(0xffffff, { transparent: true, opacity: 0.86, roughness: 1, depthWrite: false }),
    wine: std(0x74122f, { roughness: 0.9 }),
    steel: std(0x35373a, { roughness: 0.4, metalness: 0.6 }),
    chrome: std(0xd9dcde, { roughness: 0.25, metalness: 0.9 }),
    mirror: std(0xcfd6d4, { metalness: 0.95, roughness: 0.06 }),
    mirrorDark: std(0x8f9896, { metalness: 0.95, roughness: 0.08 }),
    screen: std(0x08090a, { roughness: 0.15, metalness: 0.3 }),
    lamp: std(0xfff6dd, { emissive: 0xffeecc, emissiveIntensity: 0.9 }),
  };
  mt.mirror.name = 'Espejo · Salón'; mt.mirrorDark.name = 'Espejo · Nicho';

  /* helpers geométricos (coordenadas del modelo) */
  const add = (geo, material, parent = venue, name = '') => { const m = new T.Mesh(geo, material); m.castShadow = false; m.receiveShadow = true; m.name = name; parent.add(m); return m; };
  /** Polígono horizontal a la altura y, con UV en metros/uvSize. */
  function flat(pts, y, material, uvSize = 1, parent = venue, name = '', down = false) {
    const contour = pts.map(p => new T.Vector2(p[0], p[1])), tris = T.ShapeUtils.triangulateShape(contour, []);
    const pos = [], uv = [], nrm = [], idx = [];
    for (const p of pts) { pos.push(p[0], y, p[1]); uv.push(p[0] / uvSize, p[1] / uvSize); nrm.push(0, down ? -1 : 1, 0); }
    // el frente del triángulo debe mirar hacia arriba (pisos) o hacia abajo (plafones)
    for (const [a, b, c2] of tris) { const up = (pts[b][1] - pts[a][1]) * (pts[c2][0] - pts[a][0]) - (pts[b][0] - pts[a][0]) * (pts[c2][1] - pts[a][1]) > 0; if (up !== down) idx.push(a, b, c2); else idx.push(a, c2, b); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new T.Float32BufferAttribute(nrm, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    const m = add(g, material, parent, name); m.castShadow = false; return m;
  }
  /** Muro vertical delgado entre a y b. uv: {fit:true} estira la textura; si no, repite cada `tu`×`tv` metros. */
  function wall(a, b, y0, y1, material, o = {}) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L, off = o.off || 0, nx = -dz * off, nz = dx * off;
    const u1 = o.fit ? 1 : L / (o.tu || 1), v1 = o.fit ? 1 : (y1 - y0) / (o.tv || 1), u0 = o.u0 || 0;
    const g = new T.BufferGeometry();
    g.setAttribute('position', new T.Float32BufferAttribute([a[0] + nx, y0, a[1] + nz, b[0] + nx, y0, b[1] + nz, b[0] + nx, y1, b[1] + nz, a[0] + nx, y1, a[1] + nz], 3));
    const flipU = o.flipU ? 1 : 0;
    g.setAttribute('uv', new T.Float32BufferAttribute(flipU ? [u0 + u1, 0, u0, 0, u0, v1, u0 + u1, v1] : [u0, 0, u0 + u1, 0, u0 + u1, v1, u0, v1], 2));
    g.setIndex([0, 1, 2, 0, 2, 3]); g.computeVertexNormals();
    const m = add(g, material, o.parent || venue, o.name || ''); if (o.noShadow) m.castShadow = false; return m;
  }
  /** Caja orientada a lo largo del segmento a→b (ancho `th`), entre y0 e y1. */
  function slab(a, b, y0, y1, th, material, o = {}) {
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]), g = new T.BoxGeometry(L + (o.ext || 0), y1 - y0, th);
    const m = add(g, material, o.parent || venue, o.name || '');
    const off = o.off || 0, dx = (b[0] - a[0]) / L, dz = (b[1] - a[1]) / L;
    m.position.set((a[0] + b[0]) / 2 - dz * off, (y0 + y1) / 2, (a[1] + b[1]) / 2 + dx * off); m.rotation.y = Math.atan2(-(b[1] - a[1]), b[0] - a[0]);
    if (o.noShadow) m.castShadow = false; return m;
  }
  const box = (w, h, d, x, y, z, material, parent = venue, name = '') => { const m = add(new T.BoxGeometry(w, h, d), material, parent, name); m.position.set(x, y, z); m.castShadow = parent !== roof; return m; };

  /* ── 1. Pisos ── */
  flat(POLY.hall, -0.02, std(0x8f8d86), 1, venue, 'Base del salón');
  /** Cuadrilátero inclinado: puntos [x, y, z]. */
  function quad(a, b, c2, d, material, name = '', uvS = 1.2) {
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([...a, ...b, ...c2, ...d], 3));
    g.setAttribute('uv', new T.Float32BufferAttribute([a[0] / uvS, a[2] / uvS, b[0] / uvS, b[2] / uvS, c2[0] / uvS, c2[2] / uvS, d[0] / uvS, d[2] / uvS], 2)); g.setIndex([0, 1, 2, 0, 2, 3]); g.computeVertexNormals();
    if (g.attributes.normal.getY(0) < 0) { g.setIndex([0, 2, 1, 0, 3, 2]); g.computeVertexNormals(); }
    const m = add(g, material, venue, name); m.castShadow = false; return m;
  }
  flat(POLY.tile, Y.tile, mt.tile, 1, venue, 'Loseta blanca 33 × 33 cm');
  // acceso: piso blanco al nivel de la alfombra, rampa blanca hacia la loseta y rampa alfombrada de la puerta
  flat(POLY.access, Y.carpet + 0.002, mt.concrete, 1.4, venue, 'Piso blanco de acceso');
  quad([P.R[0], 0, 6.5], [eastX(6.5), 0, 6.5], [eastX(9.1), Y.tile, 9.1], [P.tileS[0], Y.tile, 9.1], mt.concrete, 'Rampa blanca', 1.4);
  wall(P.R, P.tileS, 0, Y.tile + 0.12, mt.white, { name: 'Guarnición de la rampa' });
  { const e = POLY.entryRamp; quad([e[0][0], DOOR_Y, e[0][1]], [e[1][0], DOOR_Y, e[1][1]], [e[2][0], 0.004, e[2][1]], [e[3][0], 0.004, e[3][1]], mt.carpet, 'Rampa de la entrada');
    for (const [a, b] of [[e[0], e[3]], [e[1], e[2]]]) { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([a[0], DOOR_Y, a[1], b[0], 0, b[1], a[0], 0.12, a[1], b[0], 0.12, b[1]], 3)); g.setIndex([0, 1, 2, 1, 3, 2]); g.computeVertexNormals(); add(g, mt.white, venue, 'Costado de la rampa'); } }
  flat(POLY.dance, Y.wood, mt.wood, 2, venue, 'Pista de madera');
  flat(POLY.carpetB, Y.carpet, mt.carpet, 1.2, venue, 'Alfombra');
  flat(POLY.carpetA, Y.carpet, mt.carpet, 1.2, venue, 'Alfombra');
  flat(POLY.stage, Y.plat, mt.carpetGrey, 1.2, venue, 'Escenario');
  flat(POLY.plat1, Y.plat, mt.carpetGrey, 1.2, venue, 'Plataforma de ventanales');
  flat(POLY.plat2, Y.plat, mt.carpetGrey, 1.2, venue, 'Plataforma de ventanales');
  const northGrey = POLY.north;
  flat(northGrey, Y.plat, mt.carpetGrey, 1.2, venue, 'Zona de bar');
  flat(POLY.red, Y.tile + 0.004, mt.red, 1.2, venue, 'Alfombra roja');
  quad([14.6, 0.004, 31.2], [TILE_X, Y.tile, 31.2], [TILE_X, Y.tile, 32.4], [14.6, 0.004, 32.4], mt.red, 'Rampa de alfombra roja');
  wall([14.6, 32.4], P.redS, Y.tile, Y.plat, mt.band);
  // tapa blanca brillante del escenario (el trapecio del frente)
  { const n0 = normal(P.stA, P.stB), d = inPoly(POLY.stage, ...shift(lerp(P.stA, ST0, .5), n0, 0.4)) ? 1.7 : -1.7;
    flat([P.stA, ST0, shift(ST0, n0, d), shift(P.stA, n0, d)], Y.plat + 0.012, std(0xf6f5f1, { roughness: 0.12 }), 1, venue, 'Piso blanco del escenario'); }

  /* ── 2. Frentes de plataformas, escalones y barandales ── */
  const front = (a, b, y0 = Y.carpet, y1 = Y.plat) => { wall(a, b, y0, y1 - 0.13, mt.white, { name: 'Frente de plataforma' }); wall(a, b, y1 - 0.13, y1, mt.band); };
  front(P.stA, [PLAT2_X, 20.7], Y.wood); front([PLAT2_X, 22.2], [PLAT2_X, 31.0]);
  front(P.stB, along(P.stB, P.p1S, 4.6)); front(along(P.stB, P.p1S, 5.9), P.G);
  wall(P.G, P.p1S, Y.tile, Y.plat, mt.band);
  // frente del escenario: tres paneles de líneas negras, cada uno con su medallón; el resto del frente es liso
  { const n = 3, pm = std(0xffffff, { map: rep(TEX.stage(), 1, 1), roughness: 0.6 });
    wall(P.stA, ST0, Y.wood, Y.plat, pm, { tu: ST_LEN / n, tv: Y.plat - Y.wood, name: 'Frente del escenario' });
    front(ST0, P.stB, Y.wood);
    const nrm = normal(P.stA, P.stB), sg = inPoly(POLY.dance, ...shift(lerp(P.stA, ST0, .5), nrm, 0.3)) ? 1 : -1;
    const med = new T.MeshStandardMaterial({ map: TEX.medallion(), transparent: true, roughness: 0.5, metalness: 0.25, side: T.DoubleSide });
    for (let i = 0; i < n; i++) { const p = shift(lerp(P.stA, ST0, (i + .5) / n), nrm, sg * 0.014), m = add(new T.CircleGeometry(0.228, 36), med, venue, 'Medallón'); m.position.set(p[0], (Y.wood + Y.plat) / 2, p[1]); m.rotation.y = Math.atan2(nrm[0] * sg, nrm[1] * sg); m.castShadow = false; } }
  /** Escalones que bajan desde la arista a→b (nivel yTop) hacia el lado `n`. */
  function steps(a, b, yTop, yBot, n, risers, tread = 0.3, treadMat = mt.band, riserMat = mt.band) {
    const h = (yTop - yBot) / risers;
    for (let i = 1; i < risers; i++) { const a0 = shift(a, n, tread * (i - 1)), b0 = shift(b, n, tread * (i - 1)), a1 = shift(a, n, tread * i), b1 = shift(b, n, tread * i), y = yTop - h * i;
      flat([a0, b0, b1, a1], y, treadMat, 1); wall(a1, b1, y - h, y, riserMat); wall(a0, a1, yBot, y, riserMat); wall(b0, b1, yBot, y, riserMat); }
  }
  /** Barandal de madera con tablero tallado, del pie (abajo) a la cabeza (arriba). */
  function rail(foot, head, yFoot, yHead) {
    const g = new T.BufferGeometry(), h = 0.92;
    g.setAttribute('position', new T.Float32BufferAttribute([foot[0], yFoot, foot[1], head[0], yHead - 0.1, head[1], head[0], yHead + h, head[1], foot[0], yFoot + h, foot[1]], 3));
    g.setAttribute('uv', new T.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); g.setIndex([0, 1, 2, 0, 2, 3]); g.computeVertexNormals(); add(g, mt.woodTrim, venue, 'Barandal de madera');
    const top = slab(foot, head, 0, 0.07, 0.11, mt.woodTrim); top.position.y = (yFoot + yHead) / 2 + h + 0.02; top.rotation.z = Math.atan2(yHead - yFoot, dist(foot, head)) * (1); top.scale.x = Math.hypot(dist(foot, head), yHead - yFoot) / dist(foot, head) + 0.12;
    box(0.13, h + 0.12, 0.13, foot[0], yFoot + (h + 0.12) / 2, foot[1], mt.woodTrim);
  }
  // escalones de la plataforma 2 (junto al escenario)
  steps([PLAT2_X, 20.7], [PLAT2_X, 22.2], Y.plat, Y.carpet, [1, 0], 3);
  rail([PLAT2_X + 0.62, 20.66], [PLAT2_X, 20.66], Y.carpet + 0.18, Y.plat); rail([PLAT2_X + 0.62, 22.24], [PLAT2_X, 22.24], Y.carpet + 0.18, Y.plat);
  // escalones de la plataforma 1
  { const a = along(P.stB, P.p1S, 4.6), b = along(P.stB, P.p1S, 5.9), n0 = normal(P.stB, P.p1S), sg = inPoly(POLY.carpetA, ...shift(lerp(a, b, .5), n0, 0.4)) ? 1 : -1, n = [n0[0] * sg, n0[1] * sg];
    steps(a, b, Y.plat, Y.carpet, n, 3); rail(shift(a, n, 0.62), a, Y.carpet + 0.18, Y.plat); rail(shift(b, n, 0.62), b, Y.carpet + 0.18, Y.plat); }
  // escalones anchos hacia el bar
  steps([PLAT2_X, 31.9], [14.6, 31.9], Y.plat, Y.carpet, [0, -1], 3);
  wall([14.6, 31.0], [14.6, 32.4], Y.carpet, Y.plat, mt.white);
  { const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([14.6, 0, 31.2, TILE_X, 0, 31.2, TILE_X, Y.tile + 0.14, 31.2, 14.6, 0.14, 31.2], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); g.computeVertexNormals(); add(g, mt.white, venue, 'Murete blanco de la rampa'); }
  // borde de la loseta: dos peraltes blancos corridos (se baja por todo el borde)
  const tileEdge = (a, b, low) => { const n0 = normal(a, b), sg = surface(s, ...shift(lerp(a, b, .5), n0, 0.5)) < Y.tile - 0.05 ? 1 : -1, n = [n0[0] * sg, n0[1] * sg], a1 = shift(a, n, 0.3), b1 = shift(b, n, 0.3);
    wall(a, b, Y.tile / 2, Y.tile, mt.white, { name: 'Peralte de loseta' }); flat([a, b, b1, a1], Y.tile / 2, mt.tile, 1); wall(a1, b1, low, Y.tile / 2, mt.white); };
  tileEdge([TILE_X, 31.0], [TILE_X, 20.9], Y.carpet); tileEdge([TILE_X, 20.9], P.Tc, Y.wood); tileEdge(P.Tc, P.tileS, Y.carpet);
  // postes de madera en el borde de loseta
  for (const d of [1.5, 3.2, 5.0]) { const p = along(P.Tc, P.tileS, d); box(0.14, 0.55, 0.14, p[0], Y.tile + 0.275, p[1], mt.woodTrim, venue, 'Poste de madera'); }
  for (const z of [15.5, 19.8, 24.0, 28.1]) box(0.14, 0.55, 0.14, TILE_X - 0.08, Y.tile + 0.275, z, mt.woodTrim, venue, 'Poste de madera');

  /* ── 3. Ventanales ── */
  function windows(a, b, floorY, o = {}) {
    const L = dist(a, b), n = Math.max(1, Math.round(L / 1.45)), top = o.top || 3.05, sill = floorY + 0.12, nrm0 = normal(a, b), mid = lerp(a, b, .5);
    const inward = inPoly(POLY.hall, ...shift(mid, nrm0, 0.6)) ? 1 : -1, nIn = [nrm0[0] * inward, nrm0[1] * inward];
    slab(a, b, floorY, sill, 0.16, mt.white, { name: 'Antepecho' });
    wall(a, b, sill, top, mt.glass, { noShadow: true, name: 'Cristal' });
    slab(a, b, top, top + 0.16, 0.18, mt.frame); slab(a, b, floorY + 1.0, floorY + 1.06, 0.07, mt.frame, { noShadow: true });
    for (let i = 0; i <= n; i++) { const p = lerp(a, b, i / n); box(0.07, top - floorY, 0.1, p[0], (top + floorY) / 2, p[1], mt.frame).rotation.y = Math.atan2(-(b[1] - a[1]), b[0] - a[0]); }
    // cortinas blancas
    const mode = o.curtains || opt.visillos; if (mode === 'sin') return;
    for (let i = 0; i < n; i++) { const p0 = shift(lerp(a, b, (i + 0.06) / n), nIn, 0.16), p1 = shift(lerp(a, b, (i + 0.94) / n), nIn, 0.16); sheer(p0, p1, floorY + 0.14, top - 0.04, mode === 'amarradas'); }
  }
  /** Visillo blanco entre p0 y p1; amarrado = forma de reloj de arena. */
  function sheer(p0, p1, y0, y1, tied) {
    const w = dist(p0, p1), h = y1 - y0, seg = 14, rows = 12, pos = [], uv = [], idx = [];
    const dirx = (p1[0] - p0[0]) / w, dirz = (p1[1] - p0[1]) / w, nx = -dirz, nz = dirx;
    for (let j = 0; j <= rows; j++) { const t = j / rows, yy = y0 + h * t;
      const pinch = tied ? 0.2 + 0.8 * Math.pow(Math.abs(t - 0.36) / 0.64, t > 0.36 ? 0.75 : 1.3) * (t > 0.36 ? 1 : 0.62) : 1;
      for (let i = 0; i <= seg; i++) { const u = i / seg, x = (u - .5) * w * Math.min(1, pinch), fold = Math.sin(u * Math.PI * 7) * 0.035 * (tied ? 0.6 + pinch : 1);
        pos.push(p0[0] + dirx * (w / 2 + x) + nx * fold, yy, p0[1] + dirz * (w / 2 + x) + nz * fold); uv.push(u, t); } }
    for (let j = 0; j < rows; j++) for (let i = 0; i < seg; i++) { const a = j * (seg + 1) + i, b = a + 1, c_ = a + seg + 1, d = c_ + 1; idx.push(a, b, d, a, d, c_); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    const m = add(g, mt.sheer, venue, tied ? 'Cortina blanca amarrada' : 'Visillo blanco'); m.castShadow = false; m.renderOrder = 2; return m;
  }
  windows(P.w1, [WEST_X, 17.2], Y.plat);                                   // plataforma 2
  windows([WEST_X, 17.2], P.w2, Y.plat, { curtains: opt.visillos === 'sin' ? 'sin' : 'sueltas' });   // fondo del escenario
  windows(P.w2, P.stC, Y.plat, { curtains: opt.visillos === 'sin' ? 'sin' : 'sueltas' });
  windows(P.stC, P.s1, Y.plat);                                             // plataforma 1
  windows(P.barWinN, P.w1, Y.plat);                                         // zona de bar
  // muro sur: cancel de cristal y puerta con vinil
  { const a = P.s1, b = P.s2, doorA = lerp(a, b, 0.42), doorB = lerp(a, b, 0.74);
    slab(a, b, 2.95, 3.6, 0.18, mt.white, { name: 'Muro de acceso' }); wall(a, doorA, 0.1, 2.95, mt.glass, { noShadow: true }); wall(doorB, b, DOOR_Y, 2.95, mt.stucco, { tu: 1.5, tv: 1.5 });
    slab(a, doorA, DOOR_Y, 0.1, 0.12, mt.white);
    for (const t of [0, .14, .28, .42, .58, .74]) { const p = lerp(a, b, t); box(0.07, 2.95 - DOOR_Y, 0.1, p[0], (2.95 + DOOR_Y) / 2, p[1], mt.frame); }
    slab(a, doorB, 2.42, 2.5, 0.08, mt.frame, { noShadow: true });
    const decal = new T.MeshStandardMaterial({ map: TEX.door(), transparent: true, opacity: 0.9, side: T.DoubleSide, roughness: 0.6 });
    wall(doorA, lerp(a, b, .58), DOOR_Y + 0.05, 2.42, decal, { fit: true, off: 0.02, noShadow: true, name: 'Puerta de acceso' }); wall(lerp(a, b, .58), doorB, DOOR_Y + 0.05, 2.42, decal, { fit: true, off: 0.02, noShadow: true, name: 'Puerta de acceso' });
    const n0 = normal(a, b), inw = inPoly(POLY.hall, ...shift(lerp(a, b, .5), n0, 0.6)) ? 1 : -1;
    flat([shift(a, n0, -inw * 0.05), shift(b, n0, -inw * 0.05), shift(b, n0, -4.5 * inw), shift(a, n0, -4.5 * inw)], DOOR_Y - 0.02, mt.concrete, 2, venue, 'Terraza de acceso'); }

  /* ── 4. Muro oriente: celosía de cuadros, mural de cerezos, escalera, mezanine y nicho ── */
  const eA = [eastX(1.0), 1.0], eB = [eastX(MURAL_Z0), MURAL_Z0], eC = [eastX(STAIR_Z1), STAIR_Z1], eD = P.ne;
  // muro blanco de la entrada: espejitos cuadrados salpicados y, al pie, una jardinera corrida con plantas
  { wall(eA, eB, DOOR_Y, 3.7, mt.stucco, { tu: 1.5, tv: 1.5, name: 'Muro oriente' });
    const part0 = shift(eA, [-1, 0], 0.5), part1 = shift(eB, [-1, 0], 0.5), L = dist(part0, part1), dirz = (part1[1] - part0[1]) / L, dirx = (part1[0] - part0[0]) / L;
    wall(part0, part1, 0, 3.7, mt.stucco, { tu: 1.5, tv: 1.5, name: 'Muro de espejitos' });
    const r = rng(77), yaw = Math.atan2(-dirz, dirx) + Math.PI / 2, cell = 0.36;
    for (let i = 1; i < L / cell - 1; i++) for (let j = 0; j < 7; j++) { if (r() > 0.36) continue;
      const p = lerp(part0, part1, (i + (j % 2) * 0.5) * cell / L), m = box(0.014, 0.17, 0.17, p[0] - 0.012, 0.95 + j * cell, p[1], mt.mirror, venue, 'Espejito'); m.rotation.y = yaw; m.castShadow = false; }
    // jardinera: sigue el piso (acceso a nivel de alfombra y luego la loseta)
    const zJ = 6.6, tJ = (zJ - part0[1]) / (part1[1] - part0[1]), mid = lerp(part0, part1, tJ), soil = std(0x3a2a1c, { roughness: 1 }), greens = [0x2f6b3a, 0x3f8a4a, 0x4f9a3f, 0x275a31].map(c => std(c, { roughness: 0.8 }));
    for (const [a, b, top] of [[lerp(part0, part1, 0.03), mid, 0.46], [mid, lerp(part0, part1, 0.985), Y.tile + 0.46]]) {
      slab(shift(a, [-1, 0], 0.26), shift(b, [-1, 0], 0.26), 0, top, 0.46, mt.white, { name: 'Jardinera' });
      slab(shift(a, [-1, 0], 0.26), shift(b, [-1, 0], 0.26), top, top + 0.012, 0.36, soil, { name: 'Tierra de la jardinera' });
      const n = Math.round(dist(a, b) / 0.42);
      for (let i = 0; i < n; i++) { const c = shift(lerp(a, b, (i + .5) / n), [-1, 0], 0.26 + (r() - .5) * 0.1), g1 = greens[(r() * 4) | 0], g2 = greens[(r() * 4) | 0];
        const bush = add(new T.IcosahedronGeometry(0.17 + r() * 0.06, 1), g1, venue, 'Planta'); bush.position.set(c[0], top + 0.16, c[1]); bush.scale.set(1, 0.85 + r() * 0.5, 1.15); bush.castShadow = true;
        for (let k = 0; k < 4; k++) { const leaf = add(new T.ConeGeometry(0.045, 0.42 + r() * 0.25, 5), g2, venue, 'Hoja'); leaf.position.set(c[0] + (r() - .5) * 0.16, top + 0.3, c[1] + (r() - .5) * 0.3); leaf.rotation.set((r() - .5) * 0.9, r() * 3, (r() - .5) * 0.9); } } } }
  // mural de cerezos (junto a la escalera) — llega hasta el plafón del mezanine
  { const mm = std(0xffffff, { map: photos.cerezos, roughness: 0.9 }); wall(eB, eC, Y.tile, Y.mezzCeil, mm, { fit: true, off: -0.02, flipU: true, name: 'Mural de cerezos' }); }
  // escalera al mezanine: sube hacia el norte pegada al muro
  { const n = 13, h = (Y.mezz - Y.tile) / n, z0 = STAIR_Z0, run = (STAIR_Z1 - z0) / (n - 1), w = 1.3, white = std(0xf4f3ee, { roughness: 0.9 });
    for (let i = 0; i < n - 1; i++) { const za = z0 + run * i, zb = za + run, xa = eastX(za) - 0.05, y = Y.tile + h * (i + 1);
      flat([[xa - w, za], [xa, za], [xa, zb], [xa - w, zb]], y, mt.band, 1, venue, 'Escalón'); wall([xa - w, za], [xa, za], y - h, y, white, { name: 'Peralte' }); }
    const zTop = z0 + run * (n - 1);
    // alfarda y pasamanos de madera, y costado cerrado en negro
    const xs = z => eastX(z) - w - 0.05, a = [xs(z0), z0], b = [xs(zTop), zTop];
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([a[0], Y.tile, a[1], b[0], Y.tile, b[1], b[0], Y.mezz, b[1]], 3)); g.setIndex([0, 1, 2]); g.computeVertexNormals(); add(g, mt.black, venue, 'Costado de escalera');
    const g2 = new T.BufferGeometry(); g2.setAttribute('position', new T.Float32BufferAttribute([a[0] - 0.03, Y.tile + 0.05, a[1], b[0] - 0.03, Y.mezz, b[1], b[0] - 0.03, Y.mezz + 0.95, b[1], a[0] - 0.03, Y.tile + 1.0, a[1]], 3)); g2.setAttribute('uv', new T.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); g2.setIndex([0, 1, 2, 0, 2, 3]); g2.computeVertexNormals(); add(g2, mt.woodTrim, venue, 'Alfarda de madera');
    wall([xs(z0), z0], [eastX(z0), z0], Y.tile, Y.tile + h, white); }
  // mezanine: losa, pretil con remate de madera y gran cornisa de tronco
  const mzA = [parapetX(STAIR_Z1), STAIR_Z1], mzB = MZN;
  { const slabMat = std(0xffffff, { map: TEX.carpet(), roughness: 1, transparent: opt.mezanine === 'transparente', opacity: opt.mezanine === 'transparente' ? 0.18 : 1, depthWrite: opt.mezanine !== 'transparente' });
    const upper = new T.Group(); upper.name = 'Mezanine'; venue.add(upper);
    const fl = flat(POLY.mezz, Y.mezz, slabMat, 1.2, upper, 'Piso del mezanine'); fl.userData.noMerge = true;
    if (opt.mezanine !== 'transparente') flat(POLY.mezz, Y.nookCeil, mt.ceiling, 1, upper, 'Plafón del nicho', true);
    slab(mzA, mzB, Y.nookCeil, Y.mezz + 0.84, 0.1, mt.white, { parent: upper, name: 'Pretil del mezanine' });
    slab(mzA, mzB, Y.mezz + 0.84, Y.mezz + 0.89, 0.2, mt.woodDark, { parent: upper, name: 'Remate de madera' });
    slab(mzA, [eastX(STAIR_Z1) - 1.4, STAIR_Z1], Y.nookCeil, Y.mezz + 0.84, 0.1, mt.white, { parent: upper });
    // cornisa: tronco barnizado corrido
    const L = dist(mzA, mzB), log = add(new T.CylinderGeometry(0.46, 0.46, L + 0.3, 28, 1, false), std(0xffffff, { map: rep(photos.madera, 6, 1), roughness: 0.28, emissive: 0x9a5a1c, emissiveIntensity: 0.32 }), upper, 'Cornisa de tronco');
    const c0 = lerp(mzA, mzB, .5); log.position.set(c0[0] - 0.18, Y.nookCeil + 0.18, c0[1]); log.rotation.set(Math.PI / 2, 0, 0); log.rotation.order = 'YXZ'; log.rotation.y = Math.atan2(mzB[0] - mzA[0], mzB[1] - mzA[1]);
    // muro del fondo del mezanine: liso, turquesa (así se ve en el video; antes llevaba un recorte equivocado)
    wall(eC, eD, Y.mezz, Y.mezzCeil, std(0x27a6b4, { roughness: 0.92 }), { off: -0.02, name: 'Muro turquesa del mezanine' }); }
  // nicho de espejos bajo el mezanine
  { const back0 = [eastX(STAIR_Z1) - 0.12, STAIR_Z1], back1 = [P.ne[0] - 0.1, P.ne[1] + 0.05], L = dist(back0, back1), nB = Math.round(L / 1.7);
    wall(back0, back1, Y.tile, Y.nookCeil, mt.dark, { name: 'Fondo del nicho' });
    for (let i = 0; i < nB; i++) { const a = lerp(back0, back1, (i + 0.04) / nB), b = lerp(back0, back1, (i + 0.96) / nB); wall(a, b, Y.tile + 0.95, Y.nookCeil - 0.12, mt.mirrorDark, { off: 0.03, name: 'Espejo del nicho', noShadow: true }); const p = lerp(back0, back1, i / nB); box(0.06, Y.nookCeil - Y.tile, 0.09, p[0] - 0.04, (Y.nookCeil + Y.tile) / 2, p[1], mt.woodTrim); }
    slab(back0, back1, Y.tile, Y.tile + 0.9, 0.36, std(0x5a2f1c, { roughness: 0.4 }), { off: 0.2, name: 'Banca de madera' });
    wall([parapetX(STAIR_Z1), STAIR_Z1], [eastX(STAIR_Z1) - 1.4, STAIR_Z1], Y.tile, Y.nookCeil, mt.mirrorDark, { name: 'Espejo lateral' });
    for (const z of NOOK_COLS_Z) { const x = nookColX(z); box(0.3, Y.nookCeil - Y.tile, 0.3, x, (Y.nookCeil + Y.tile) / 2, z, mt.mirror, venue, 'Columna de espejo'); box(0.36, 0.85, 0.36, x, Y.tile + 0.425, z, mt.woodTrim, venue, 'Base de madera'); }
    // tronco bajo (barra) en los extremos del nicho
    const lowLog = (z0, z1) => { const a = [parapetX(z0) + 0.1, z0], b = [parapetX(z1) + 0.1, z1], Ld = dist(a, b), m = add(new T.CylinderGeometry(0.5, 0.5, Ld, 24, 1, false, 0, Math.PI), std(0xffffff, { map: rep(photos.madera, 3, 1), roughness: 0.28, emissive: 0x9a5a1c, emissiveIntensity: 0.25 }), venue, 'Barra de tronco'), cc = lerp(a, b, .5);
      m.position.set(cc[0], Y.tile + 0.42, cc[1]); m.rotation.order = 'YXZ'; m.rotation.set(Math.PI / 2, Math.atan2(b[0] - a[0], b[1] - a[1]), 0); m.scale.set(1, 1, 0.84); box(0.62, 0.42, Ld, cc[0], Y.tile + 0.21, cc[1], mt.woodTrim).rotation.y = Math.atan2(b[0] - a[0], b[1] - a[1]); };
    lowLog(28.5, 31.3); }

  /* ── 5. Extremo norte: muro de piedra, biombos rojos, bar y fondo rojo ── */
  { const L = dist(P.ne, P.stoneEnd), sm = std(0xffffff, { map: rep(photos.piedra, 1, 1), roughness: 0.95 });
    wall(P.ne, P.stoneEnd, Y.tile, 3.2, sm, { tu: 2.4, tv: 2.4, name: 'Muro de piedra volcánica' }); wall(P.ne, P.stoneEnd, 3.2, 5.0, mt.white);
    for (let d = 0; d <= L; d += 1.55) { const p = shift(along(P.ne, P.stoneEnd, Math.min(d, L - 0.05)), normal(P.ne, P.stoneEnd), inPoly(POLY.hall, ...shift(lerp(P.ne, P.stoneEnd, .5), normal(P.ne, P.stoneEnd), 0.5)) ? 0.05 : -0.05); box(0.11, 3.2 - Y.tile, 0.09, p[0], (3.2 + Y.tile) / 2, p[1], mt.post, venue, 'Poste de madera').rotation.y = Math.atan2(-(P.stoneEnd[1] - P.ne[1]), P.stoneEnd[0] - P.ne[0]); }
    wall(P.stoneEnd, P.redBack, Y.tile, 3.2, mt.dark); }
  const celosia = (a, b, y0, y1, color, backColor, glow = 0) => {
    wall(a, b, y0, y1, std(backColor, glow ? { emissive: backColor, emissiveIntensity: glow } : {}), {});
    const fm = std(color, { alphaMap: photos.celosia, alphaTest: 0.5, roughness: 0.55 }), n = Math.max(1, Math.round(dist(a, b) / 1.45));
    for (const off of [0.022, -0.022]) wall(a, b, y0, y1, fm, { tu: dist(a, b) / n, tv: y1 - y0, off, name: 'Celosía de hojas' });
    const fr = std(color, { roughness: 0.55 }); slab(a, b, y1 - 0.05, y1, 0.07, fr); slab(a, b, y0, y0 + 0.05, 0.07, fr); for (const p of [a, b]) box(0.07, y1 - y0, 0.07, p[0], (y0 + y1) / 2, p[1], fr);
  };
  celosia(P.redS, P.redBack, Y.tile, Y.tile + 2.4, 0xb3122e, 0xf3efe8);                      // biombo rojo grande
  celosia([12.55, 37.2], [13.6, 38.0], Y.tile, Y.tile + 2.25, 0xb3122e, 0xf3efe8);               // biombo rojo del fondo
  // muro de barra, repisas, cuadros y TV
  { const a = P.barWallS, b = P.barWallN, n0 = normal(a, b), inw = inPoly(POLY.hall, ...shift(lerp(a, b, .5), n0, 0.5)) ? 1 : -1, n = [n0[0] * inw, n0[1] * inw];
    wall(a, b, Y.plat, 3.6, mt.stucco, { tu: 1.5, tv: 1.5, name: 'Muro de la barra' }); wall(a, lerp(a, b, .42), Y.plat, Y.plat + 0.95, std(0x8d8a86, { roughness: 0.7 }), { off: 0.015 * inw });
    const s0 = lerp(a, b, .5), s1 = lerp(a, b, .86);
    for (const y of [1.95, 2.4]) { slab(shift(s0, n, 0.14), shift(s1, n, 0.14), y, y + 0.04, 0.28, mt.woodTrim, { name: 'Repisa' });
      const r = rng(y * 100 | 0); for (let i = 0; i < 16; i++) { const p = shift(lerp(s0, s1, (i + .5) / 16), n, 0.14), m = add(new T.CylinderGeometry(0.03, 0.036, 0.24, 8), std([0x3d6b34, 0xb08a2e, 0x7a2b1e, 0x1c1c1c, 0xcfd6cf][(r() * 5) | 0], { roughness: 0.25 }), venue, 'Botella'); m.position.set(p[0], y + 0.16, p[1]); m.castShadow = false; } }
    for (const [t, col] of [[.2, 0xc24a1e], [.36, 0xd0661c]]) { const p0 = shift(lerp(a, b, t), n, 0.03), p1 = shift(lerp(a, b, t + .1), n, 0.03); wall(p0, p1, 2.75, 3.25, std(col, { roughness: 0.6 }), { name: 'Cuadro' }); }
    wall(shift(lerp(a, b, .56), n, 0.05), shift(lerp(a, b, .7), n, 0.05), 2.75, 3.35, mt.screen, { name: 'Pantalla' });
    // barra: frente de celosía negra sobre blanco y cubierta de madera
    const c0 = shift(lerp(a, b, .52), n, 1.25), c1 = shift(lerp(a, b, .92), n, 1.25);
    celosia(c0, c1, Y.plat, Y.plat + 1.05, 0x141414, 0xf5f3ee); slab(c0, c1, Y.plat + 1.05, Y.plat + 1.11, 0.62, mt.woodTrim, { off: -0.18 * inw, ext: 0.2, name: 'Tapa de la barra' });
    wall(c0, shift(c0, n, -0.6), Y.plat, Y.plat + 1.05, mt.white);
    for (const t of [.44, .48]) { const p = shift(lerp(a, b, t), n, 0.55 + (t - .44) * 6); const g = new T.Group(); g.position.set(p[0], Y.plat, p[1]); venue.add(g); if (window.JCHProps) { window.JCHProps.parts.barril(g); g.traverse(o => { o.userData.noMerge = true; }); } } }
  // fondo rojo tipo túnel y panel negro de ramas
  { const tm = std(0xffffff, { map: photos.tunel, roughness: 0.8, emissive: 0x501008, emissiveIntensity: 0.25 }), a = lerp(P.barWallN, P.tunnelW, 0.04), b = lerp(P.barWallN, P.tunnelW, 0.9);
    wall(P.barWallN, P.tunnelW, Y.plat, 3.6, mt.dark, { name: 'Fondo del bar' }); wall(a, b, Y.plat + 0.25, Y.plat + 2.4, tm, { fit: true, off: 0.04, name: 'Fondo rojo iluminado' });
    wall(P.tunnelW, P.barWinN, Y.plat, 3.6, mt.white); celosia(lerp(P.tunnelW, P.barWinN, .12), lerp(P.tunnelW, P.barWinN, .88), Y.plat, Y.plat + 2.3, 0x151515, 0xf3f1ec);
    // camino rojo hacia el fondo
    const mid = lerp(a, b, .5), n0 = normal(a, b), inw = inPoly(POLY.hall, ...shift(mid, n0, 0.5)) ? 1 : -1, q0 = shift(mid, n0, inw * 1.2), q1 = shift(mid, n0, inw * 6.4), d0 = [(b[0] - a[0]) / dist(a, b) * 0.65, (b[1] - a[1]) / dist(a, b) * 0.65];
    flat([[q0[0] - d0[0], q0[1] - d0[1]], [q0[0] + d0[0], q0[1] + d0[1]], [q1[0] + d0[0], q1[1] + d0[1]], [q1[0] - d0[0], q1[1] - d0[1]]], Y.plat + 0.008, mt.red, 1.2, venue, 'Camino rojo');
    // vigas negras del plafón del bar
    for (const t of [.2, .5, .8]) { const p0 = lerp(P.barWallS, P.barWallN, t), p1 = lerp(P.w1, P.barWinN, t); slab(p0, p1, Y.platCeil - 0.16, Y.platCeil, 0.14, mt.black, { parent: roof, name: 'Viga negra' }); } }

  /* ── 6. Columnas, pantallas y escenario ── */
  function mirrorColumn(x, z, tvDir = 1) {
    const top = ceilY(x); box(0.3, top - Y.tile, 0.3, x, (top + Y.tile) / 2, z, mt.mirror, venue, 'Columna de espejo');
    box(0.37, 0.95, 0.37, x, Y.tile + 0.475, z, mt.woodTrim, venue, 'Base de madera'); box(0.37, 0.5, 0.37, x, top - 0.25, z, mt.woodTrim);
    // una pantalla por columna: cuelga alta y mira hacia las mesas de la loseta (oriente), inclinada hacia abajo
    const ty = top - 0.72; box(0.16, 0.08, 0.08, x + 0.2, ty + 0.08, z, mt.black, venue, 'Soporte de pantalla');
    const tv = box(0.06, 0.74, 1.28, x + 0.3, ty, z, mt.screen, venue, 'Pantalla'); tv.rotation.z = -0.2;
    const marco = box(0.05, 0.8, 1.34, x + 0.285, ty + 0.003, z, mt.black, venue, 'Marco de pantalla'); marco.rotation.z = -0.2;
  }
  for (const z of COLS_Z) mirrorColumn(TILE_X - 0.16, z);
  const whiteCol = (x, z, top = Y.platCeil, base = Y.plat) => box(0.22, top - base, 0.22, x, (top + base) / 2, z, mt.white, venue, 'Columna blanca');
  for (const z of PLAT2_COLS_Z) whiteCol(PLAT2_COL_X, z);
  for (const p of PLAT1_COLS) whiteCol(p[0], p[1]);
  whiteCol(24.28, 9.47, ceilY(24.28), Y.tile); for (const sgn of [-1, 1]) { const tv = box(1.15, 0.68, 0.06, 24.28, 3.0, 9.47 + sgn * 0.2, mt.screen, venue, 'Pantalla'); tv.rotation.x = sgn * 0.14; }
  for (const p of STAGE_COLS) whiteCol(p[0], p[1]);
  // bocinas colgadas y barra de luces del escenario
  box(0.42, 1.25, 0.42, ST0[0] - 0.12, 2.25, ST0[1] - 0.3, mt.black, venue, 'Bocina');
  // bocina grande en la columna de z = 23.1, alta y mirando al salón (no estorba a la mesa principal)
  { const x = PLAT2_COL_X + 0.11 + 0.21, z = PLAT2_COLS_Z[1]; box(0.42, 0.95, 0.42, x, 2.58, z, mt.black, venue, 'Bocina'); box(0.02, 0.84, 0.36, x + 0.215, 2.58, z, mt.band, venue, 'Rejilla de bocina'); }
  { const a = [P.stA[0], P.stA[1]], b = [ST0[0], ST0[1]]; slab(a, b, 3.2, 3.28, 0.08, mt.black, { name: 'Barra de luces' });
    for (const t of [.15, .38, .62, .85]) { const p = lerp(a, b, t), m = add(new T.CylinderGeometry(0.1, 0.12, 0.24, 12), mt.black, venue, 'Luz robótica'); m.position.set(p[0], 3.05, p[1]); } }
  // cortinas vino (tres tramos del riel): recogidas junto a sus columnas o extendidas cerrando el tramo
  function drape(a, b, y0, y1, wave = 0.07, freq = 5) {
    const w = dist(a, b), seg = Math.max(8, Math.round(w * 14)), pos = [], idx = [], dirx = (b[0] - a[0]) / w, dirz = (b[1] - a[1]) / w, nx = -dirz, nz = dirx;
    for (let j = 0; j <= 1; j++) for (let i = 0; i <= seg; i++) { const u = i / seg, f = Math.sin(u * w * freq * Math.PI) * wave; pos.push(a[0] + dirx * w * u + nx * f, j ? y1 : y0, a[1] + dirz * w * u + nz * f); }
    for (let i = 0; i < seg; i++) idx.push(i, i + 1, seg + 2 + i, i, seg + 2 + i, seg + 1 + i);
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); return add(g, mt.wine, venue, 'Cortina vino');
  }
  { const y0 = Y.plat + 0.02;
    for (const c of CURTAINS) { const p = c.pts, n = p.length - 1, open = opt[c.key] !== 'extendidas';
      for (let i = 0; i < n; i++) slab(p[i], p[i + 1], 3.2, 3.24, 0.05, mt.steel, { name: 'Riel de cortinas' });
      if (open) { drape(along(p[0], p[1], c.gap), along(p[0], p[1], c.gap + c.w), y0, 3.2, c.wave || 0.09, 9); drape(along(p[n], p[n - 1], c.gap + c.w), along(p[n], p[n - 1], c.gap), y0, 3.2, c.wave || 0.09, 9); }
      else for (let i = 0; i < n; i++) drape(i ? p[i] : along(p[0], p[1], c.gap), i < n - 1 ? p[i + 1] : along(p[n], p[n - 1], c.gap), y0, 3.2, c.wave || 0.07); } }

  /* ── 7. Plafones (grupo de techo) ── */
  { const rf = (pts, y, name = 'Plafón') => flat(pts, y, mt.ceiling, 1, roof, name, true);
    rf(POLY.stage, Y.platCeil); rf(POLY.plat1, Y.platCeil); rf(POLY.plat2, Y.platCeil); rf(northGrey, Y.platCeil, 'Plafón del bar');
    rf(POLY.red, Y.platCeil);
    // nave principal: faldón que sube desde las plataformas y plano alto hasta el mezanine
    const hall = [[PLAT2_X, 31.0], [PLAT2_X, 17.2], P.stA, P.stB, P.p1S, P.s1, P.s2, [eastX(STAIR_Z1), STAIR_Z1], [parapetX(STAIR_Z1), STAIR_Z1], MZN, P.Kn, P.K, P.stepE, [14.6, 31.9], [PLAT2_X, 31.9]];
    { // plano inclinado: y = ceilY(x)
      const contour = hall.map(p => new T.Vector2(p[0], p[1])), tris = T.ShapeUtils.triangulateShape(contour, []), pos = [], idx = [];
      for (const p of hall) pos.push(p[0], ceilY(p[0]), p[1]);
      for (const [a, b, c2] of tris) { const up = (hall[b][1] - hall[a][1]) * (hall[c2][0] - hall[a][0]) - (hall[b][0] - hall[a][0]) * (hall[c2][1] - hall[a][1]) > 0; if (up) idx.push(a, c2, b); else idx.push(a, b, c2); }
      const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals(); g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(hall.length * 2), 2)); add(g, mt.ceiling, roof, 'Plafón de la nave'); }
    const fascia = (a, b, base = Y.platCeil) => { const g = new T.BufferGeometry(), ya = Math.max(base, ceilY(a[0])), yb = Math.max(base, ceilY(b[0])); g.setAttribute('position', new T.Float32BufferAttribute([a[0], base, a[1], b[0], base, b[1], b[0], yb, b[1], a[0], ya, a[1]], 3)); g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(8), 2)); g.setIndex([0, 1, 2, 0, 2, 3]); g.computeVertexNormals(); add(g, mt.ceiling, roof, 'Faldón del plafón'); };
    fascia([PLAT2_X, 17.2], P.stA); fascia(P.stA, P.stB); fascia(P.stB, P.p1S); fascia([PLAT2_X, 31.9], [14.6, 31.9]); fascia([14.6, 31.9], P.stepE); fascia(P.stepE, P.K); fascia(P.K, P.Kn); fascia(P.p1S, P.s1); fascia(P.s1, P.s2);
    rf(POLY.mezz, Y.mezzCeil, 'Plafón del mezanine');
    { const a = [parapetX(STAIR_Z1), STAIR_Z1], b = MZN, g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute([a[0], ceilY(a[0]), a[1], b[0], ceilY(b[0]), b[1], b[0], Y.mezzCeil, b[1], a[0], Y.mezzCeil, a[1]], 3)); g.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(8), 2)); g.setIndex([0, 1, 2, 0, 2, 3]); g.computeVertexNormals(); add(g, mt.ceiling, roof, 'Faldón del mezanine'); }
    wall([eastX(1), 1], [eastX(STAIR_Z1), STAIR_Z1], 3.7, 5.0, mt.ceiling, { parent: roof, noShadow: true }); wall([parapetX(STAIR_Z1), STAIR_Z1], [eastX(STAIR_Z1), STAIR_Z1], ceilY(parapetX(STAIR_Z1)), Y.mezzCeil, mt.ceiling, { parent: roof, noShadow: true });
    // luminarias empotradas
    const r = rng(31); for (let i = 0; i < 26; i++) { const x = 11 + r() * 12, z = 5 + r() * 26; if (!inPoly(hall, x, z)) continue; const m = add(new T.CylinderGeometry(0.11, 0.11, 0.02, 14), mt.lamp, roof, 'Luminaria'); m.position.set(x, ceilY(x) - 0.02, z); m.castShadow = false; }
    const ball = add(new T.SphereGeometry(0.2, 16, 12), mt.mirror, roof, 'Esfera de espejos'); ball.position.set(14.4, ceilY(14.4) - 0.45, 15.2); }
  // muros altos sobre ventanales (cierran entre el marco y el plafón)
  for (const [a, b] of [[P.w1, P.w2], [P.w2, P.s1], [P.barWinN, P.w1]]) wall(a, b, 3.2, Y.platCeil + 0.02, mt.white, { noShadow: true });

  /* ── 8. Luz interior propia del salón ── */
  { const lights = new T.Group(); lights.name = 'Luces del salón'; venue.add(lights);
    const pl = (x, y, z, i, d, col = 0xfff1dc) => { const l = new T.PointLight(col, i, d, 1.6); l.position.set(x, y, z); lights.add(l); };
    pl(25.3, 1.9, 20.5, 0.9, 7, 0xffe9d2); pl(25.1, 1.9, 26.5, 0.9, 7, 0xffe9d2); pl(6.4, 2.3, 34.5, 0.8, 9, 0xffe2c2); }

  /* ── 9. Fusión de mallas estáticas por material (menos llamadas de dibujo) ── */
  mergeStatic(venue); mergeStatic(roof);

  /* ── 10. Cotas, rótulos y mesas ── */
  dim([WEST_X, 0.05, 0.2], [eastX(1), 0.05, 0.2], (eastX(1) - WEST_X).toFixed(1) + ' m', [(WEST_X + eastX(1)) / 2, 0.8, -0.4]);
  dim([29.1, 0.05, 1.0], [29.1, 0.05, 38.5], '37.5 m', [29.6, 0.8, 20]);
  label('ESCENARIO', 10.2, Y.plat + 1.3, 13.2, 0.7); label('PISTA', 14.3, 0.9, 15.6, 0.7); label('BAR', 6.2, 2.3, 34.2, 0.6); label('ENTRADA', 25.2, 1.2, 0.2, 0.7);
  label('MEZANINE', 24.8, Y.mezz + 1.3, 23.2, 0.7); label('NICHO DE ESPEJOS', 24.6, 1.6, 23.2, 0.7); label('LOSETA', 20.6, 1.0, 21.5, 0.6);
  const empty = new T.Group(); empty.name = 'Pista fija'; model.add(empty); const emptyDims = new T.Group(); dimGroup.add(emptyDims);
  s.tables.forEach(makeTable);
  return { floorGroup: empty, floorDims: emptyDims, floorSelection: null };
}

/** Une en una sola malla por material todo lo estático de `root` (sin luces ni grupos marcados noMerge). */
function mergeStatic(root) {
  root.updateMatrixWorld(true);
  const inv = new T.Matrix4().copy(root.matrixWorld).invert(), buckets = new Map(), remove = [];
  root.traverse(o => {
    if (!o.isMesh || o.userData.noMerge || Array.isArray(o.material) || o.isInstancedMesh) return;
    let p = o.parent, skip = false; while (p && p !== root) { if (p.userData.noMerge) skip = true; p = p.parent; } if (skip) return;
    const m = new T.Matrix4().multiplyMatrices(inv, o.matrixWorld), g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone();
    g.applyMatrix4(m); if (m.determinant() < 0) { const pa = g.attributes.position; for (const at of Object.values(g.attributes)) for (let i = 0; i < pa.count; i += 3) for (let k = 0; k < at.itemSize; k++) { const a = (i + 1) * at.itemSize + k, b = (i + 2) * at.itemSize + k, t = at.array[a]; at.array[a] = at.array[b]; at.array[b] = t; } }
    const key = o.material.uuid + (o.castShadow ? 'c' : 'n') + (o.renderOrder || 0);
    if (!buckets.has(key)) buckets.set(key, { material: o.material, cast: o.castShadow, order: o.renderOrder || 0, geos: [], name: o.name });
    buckets.get(key).geos.push(g); remove.push(o);
  });
  for (const o of remove) { o.parent.remove(o); o.geometry.dispose(); }
  for (const b of buckets.values()) {
    let n = 0; for (const g of b.geos) n += g.attributes.position.count;
    const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3), uv = new Float32Array(n * 2); let k = 0;
    for (const g of b.geos) { const c = g.attributes.position.count; pos.set(g.attributes.position.array, k * 3); if (g.attributes.normal) nor.set(g.attributes.normal.array, k * 3); if (g.attributes.uv) uv.set(g.attributes.uv.array, k * 2); k += c; g.dispose(); }
    const merged = new T.BufferGeometry(); merged.setAttribute('position', new T.BufferAttribute(pos, 3)); merged.setAttribute('normal', new T.BufferAttribute(nor, 3)); merged.setAttribute('uv', new T.BufferAttribute(uv, 2));
    const mesh = new T.Mesh(merged, b.material); mesh.castShadow = b.cast; mesh.receiveShadow = true; mesh.renderOrder = b.order; mesh.name = b.name || 'Salón'; root.add(mesh);
  }
}

window.JCHEspejos = { Y, W, D, P, POLY, metrics, surface, upperAt, obstacles, optionDefs, normalizeOptions, defaults, views, walk, tour, inside, ready, photos, build, inPoly, eastX, parapetX };
})();
