#!/usr/bin/env node
/* JCH 3D · Plano para imprimir del Salón de los Espejos.
 *
 *   node scripts/plano-espejos.cjs <acomodo.json> <carpeta_salida> [nombre]
 *
 * Escribe <nombre>.svg, <nombre>.pdf (una hoja carta vertical) y <nombre>.png (2550×3300).
 * Acepta el JSON del servidor ({presentacion:{layout,title,date}}), una presentación ({layout,title}) o un layout suelto.
 *
 * La geometría sale del propio producto: se abre el editor (servidor de desarrollo en PORT 4361, o el que indique
 * PLANO_URL), se restaura el acomodo y se leen encanto.tableFootprint / chairLayout / propFootprint / tableNumber y
 * JCHEspejos (POLY, P, Y, surface, obstacles, eastX, parapetX). El dibujo en sí (SVG, mm, escala 1:150) se arma en la página.
 * Orientación: x (ventanales→espejos) va a la derecha y z (entrada→barra) hacia arriba: entrada abajo, barra arriba,
 * la misma mano que la vista en planta del 3D (el visor dibuja con scale.z = -1).
 */
'use strict';
const fs = require('fs');
const path = require('path');
const http = require('http');
const { spawn } = require('child_process');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..');
const PORT = Number(process.env.PLANO_PORT || 4361);
const URL_BASE = process.env.PLANO_URL || `http://127.0.0.1:${PORT}/`;

/* ───────────── entrada ───────────── */
function leer(file) {
  const raw = JSON.parse(fs.readFileSync(file, 'utf8'));
  const pres = raw.presentacion || (raw.layout ? raw : null);
  const layout = pres ? pres.layout : (raw.tables ? raw : null);
  if (!layout || !Array.isArray(layout.tables)) throw new Error('El JSON no trae un acomodo (layout.tables).');
  const meta = pres || {};
  const fecha = meta.date || raw.fecha || raw.date || '';
  const titulo = meta.title || raw.titulo || raw.title || '';
  return { layout: Object.assign({}, layout, { venue: 'espejos' }), titulo, fecha, venueOrig: layout.venue };
}

function esperar(url, ms) {
  const t0 = Date.now();
  return new Promise((resolve, reject) => {
    const tick = () => {
      const req = http.get(url, res => { res.resume(); resolve(); });
      req.on('error', () => { if (Date.now() - t0 > ms) reject(new Error('El servidor de desarrollo no respondió en ' + url)); else setTimeout(tick, 300); });
    };
    tick();
  });
}

/* ───────────── lectura de la geometría del producto (se ejecuta en la página) ───────────── */
async function recoger(layout) {
  encanto.restore(layout);
  await new Promise(r => setTimeout(r, 400));
  const V = JCHEspejos, st = encanto.state, P_ = window.JCHProps;
  const rot = (x, z, a) => [Math.cos(a) * x + Math.sin(a) * z, -Math.sin(a) * x + Math.cos(a) * z];
  const out = { poly: V.POLY, P: V.P, Y: V.Y, W: V.W, D: V.D, warnings: [] };
  out.eastX = [0, 1, 2, 5, 9.1, 12, 16.9, 17, 20, 25, 30, 32, 40].map(z => [z, V.eastX(z)]);
  out.parapetX = [0, 16.9, 25, 32].map(z => [z, V.parapetX(z)]);
  out.obs = V.obstacles().filter(o => !o.piso && o.label !== 'muro del salón').map(o => ({ x1: o.x1, z1: o.z1, x2: o.x2, z2: o.z2, label: o.label }));
  // cambios de nivel: bordes de las zonas donde la superficie salta más de 12 cm
  const lv = [], names = ['stage', 'plat1', 'plat2', 'north', 'tile', 'red', 'redRamp', 'whiteRamp', 'entryRamp', 'dance'];
  for (const nm of names) {
    const pts = V.POLY[nm];
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i], b = pts[(i + 1) % pts.length], L = Math.hypot(b[0] - a[0], b[1] - a[1]), n = [-(b[1] - a[1]) / L, (b[0] - a[0]) / L];
      let run = null;
      const N = Math.max(2, Math.ceil(L / 0.1));
      for (let k = 0; k <= N; k++) {
        const t = k / N, x = a[0] + (b[0] - a[0]) * t, z = a[1] + (b[1] - a[1]) * t;
        const p1 = [x + n[0] * 0.15, z + n[1] * 0.15], p2 = [x - n[0] * 0.15, z - n[1] * 0.15];
        const ok = V.inPoly(V.POLY.hall, p1[0], p1[1]) && V.inPoly(V.POLY.hall, p2[0], p2[1]) && Math.abs(V.surface(st, p1[0], p1[1]) - V.surface(st, p2[0], p2[1])) >= 0.12;
        if (ok) { if (!run) run = [x, z, x, z]; else { run[2] = x; run[3] = z; } } else if (run) { lv.push(run); run = null; }
      }
      if (run) lv.push(run);
    }
  }
  out.levels = lv.filter(r => Math.hypot(r[2] - r[0], r[3] - r[1]) > 0.15);
  const zoneOf = (x, z, piso) => {
    if (piso > 0) return 'mezanine';
    const I = k => V.inPoly(V.POLY[k], x, z);
    if (I('stage')) return 'escenario';
    if (I('plat1') || I('plat2') || I('north')) return 'plataforma';
    if (I('red') || I('redRamp')) return 'zona roja';
    if (I('tile')) return 'loseta';
    if (I('dance')) return 'pista';
    return 'alfombra';
  };
  const inside = (pts, piso) => pts.every(p => V.inPoly(V.POLY.hall, p.x, p.z)) && (piso > 0 ? pts.every(p => V.inPoly(V.POLY.mezz, p.x, p.z)) : true);
  let nTabs = 0; st.tables.forEach(t => { if (!t.principal) nTabs++; });
  let nextPrincipal = nTabs;
  out.tables = st.tables.map(t => {
    const ta = (t.angle || 0) * Math.PI / 180, w = t.w, d = t.d, cw = t.chairWidth || 0.42, cd = t.chairDepth || 0.42;
    const W = (lx, lz) => { const r = rot(lx, lz, ta); return [t.x + r[0], t.z + r[1]]; };
    const body = t.shape === 'round' ? { round: true, r: w / 2, c: [t.x, t.z] } : { round: false, pts: [[-w / 2, -d / 2], [w / 2, -d / 2], [w / 2, d / 2], [-w / 2, d / 2]].map(p => W(p[0], p[1])) };
    const chairs = encanto.chairLayout(t).map(p => [[-cw / 2, -cd / 2], [cw / 2, -cd / 2], [cw / 2, cd / 2], [-cw / 2, cd / 2]].map(q => { const r = rot(q[0], q[1], p.angle); return W(p.x + r[0], p.z + r[1]); }));
    const fp = encanto.tableFootprint(t), piso = t.piso || 0;
    const num = t.principal ? ++nextPrincipal : encanto.tableNumber(t);
    const dentro = inside(fp, piso);
    if (!dentro) out.warnings.push('La mesa ' + num + ' (' + t.x + ', ' + t.z + ') queda fuera del contorno' + (piso > 0 ? ' del mezanine' : ' del salón'));
    return { id: t.id, num, principal: !!t.principal, piso, seats: t.seats, x: t.x, z: t.z, w, d, angle: t.angle || 0, shape: t.shape, body, chairs, zone: zoneOf(t.x, t.z, piso), dentro };
  });
  out.props = (st.props || []).map(p => {
    const def = P_.byId(p.type), fp = P_.footprint(p), poly = encanto.propFootprint(p).map(q => [q.x, q.z]), piso = p.piso || 0;
    const dentro = inside(poly.map(q => ({ x: q[0], z: q[1] })), piso);
    if (!dentro && !def.flat) out.warnings.push('El objeto «' + (def.label) + '» (' + p.x + ', ' + p.z + ') queda fuera del contorno');
    return { type: p.type, label: def.label, x: p.x, z: p.z, angle: p.angle || 0, piso, flat: !!def.flat, w: fp.w, d: fp.d, poly };
  });
  return out;
}

/* ───────────── dibujo (se ejecuta en la página; devuelve el SVG) ───────────── */
function dibujar(D, meta) {
  const PW = 215.9, PH = 279.4, SC = 1000 / 150;            // mm de hoja por metro: escala 1:150
  const FONT = 'Helvetica, Arial, "Liberation Sans", "DejaVu Sans", sans-serif';
  const INK = '#111', GR = '#555', NUM = '#1c3d63';
  const hall = D.poly.hall, xs = hall.map(p => p[0]), zs = hall.map(p => p[1]);
  const xmin = Math.min(...xs), xmax = Math.max(...xs), zmin = Math.min(...zs), zmax = Math.max(...zs);
  const ox = (PW - (xmax - xmin) * SC) / 2, yb = PH - 8 - 11.5;       // Y de la hoja para z = zmin
  const X = x => ox + (x - xmin) * SC, Y = z => yb - (z - zmin) * SC;
  const f = v => (Math.round(v * 100) / 100).toString();
  const pts = a => a.map(p => f(X(p[0])) + ',' + f(Y(p[1]))).join(' ');
  const ptsMM = a => a.map(p => f(p[0]) + ',' + f(p[1])).join(' ');
  const toMM = a => a.map(p => [X(p[0]), Y(p[1])]);
  const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  const cv = document.createElement('canvas').getContext('2d');
  const tw = (s, fs, bold, ls) => { cv.font = (bold ? 'bold ' : '') + '100px ' + FONT; return cv.measureText(s).width * fs / 100 + (ls || 0) * s.length; };
  const interp = (arr, z) => { for (let i = 0; i < arr.length - 1; i++) if (z >= arr[i][0] && z <= arr[i + 1][0]) return arr[i][1] + (arr[i + 1][1] - arr[i][1]) * (z - arr[i][0]) / (arr[i + 1][0] - arr[i][0] || 1); return arr[arr.length - 1][1]; };
  const eastX = z => (z < 17 ? 28.9 - 0.075 * z : 27.62 - 0.172 * (z - 17));
  const parapetX = z => 27.16 - 0.12 * z;
  const lerp = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
  const dist = (a, b) => Math.hypot(b[0] - a[0], b[1] - a[1]);
  const shiftP = (p, n, d) => [p[0] + n[0] * d, p[1] + n[1] * d];
  const nrm = (a, b) => { const L = dist(a, b); return [-(b[1] - a[1]) / L, (b[0] - a[0]) / L]; };
  const inPoly = (poly, x, y) => { let r = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) { const [xi, yi] = poly[i], [xj, yj] = poly[j]; if ((yi > y) !== (yj > y) && x < (xj - xi) * (y - yi) / (yj - yi) + xi) r = !r; } return r; };
  const P = D.P, PL = D.poly;

  /* ── rejilla de ocupación (0.5 mm) para colocar rótulos sin encimar nada ── */
  const RES = 0.5, GW = Math.ceil(PW / RES) + 2, GH = Math.ceil(PH / RES) + 2;
  const solid = new Uint16Array(GW * GH), lab = new Uint8Array(GW * GH);
  let nextId = 1;
  const fillPoly = (grid, polyMM, id) => {
    const x0 = Math.max(0, Math.floor(Math.min(...polyMM.map(p => p[0])) / RES)), x1 = Math.min(GW - 1, Math.ceil(Math.max(...polyMM.map(p => p[0])) / RES));
    const y0 = Math.max(0, Math.floor(Math.min(...polyMM.map(p => p[1])) / RES)), y1 = Math.min(GH - 1, Math.ceil(Math.max(...polyMM.map(p => p[1])) / RES));
    for (let j = y0; j <= y1; j++) for (let i = x0; i <= x1; i++) if (inPoly(polyMM, (i + 0.5) * RES, (j + 0.5) * RES)) grid[j * GW + i] = id;
  };
  const rectPts = (cx, cy, w, h, ang) => { const a = ang * Math.PI / 180, c = Math.cos(a), s = Math.sin(a); return [[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(p => [cx + c * p[0] - s * p[1], cy + s * p[0] + c * p[1]]); };
  // ¿cabe un rectángulo girado? own = id del objeto que lo contiene (se permite), zone = rejilla donde debe caer (opcional)
  const fits = (cx, cy, w, h, ang, own, zone) => {
    const a = ang * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), st = 0.5;
    for (let u = -w / 2; u <= w / 2 + 1e-6; u += Math.min(st, w / 2 || st)) for (let v = -h / 2; v <= h / 2 + 1e-6; v += Math.min(st, h / 2 || st)) {
      const px = cx + c * u - s * v, py = cy + s * u + c * v, i = Math.floor(px / RES), j = Math.floor(py / RES);
      if (i < 0 || j < 0 || i >= GW || j >= GH || px < 8 || px > PW - 8 || py < 8 || py > PH - 8) return false;
      const k = j * GW + i;
      if (lab[k]) return false;
      if (own === undefined) { if (solid[k]) return false; } else if (solid[k] !== own) return false; // dentro de su propia huella, sin salirse
      if (zone && !zone[k]) return false;
    }
    return true;
  };
  const markLab = (cx, cy, w, h, ang, pad) => fillPoly(lab, rectPts(cx, cy, w + 2 * (pad || 0), h + 2 * (pad || 0), ang), 1);

  /* ── patrones de piso ── */
  const tile = 0.333 * SC, x0p = X(0), y0p = Y(0);
  let svg = '';
  const defs = `<defs>
<pattern id="alf" patternUnits="userSpaceOnUse" width="1.3" height="1.3" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="1.3" stroke="#bdbdbd" stroke-width="0.14"/></pattern>
<pattern id="pista" patternUnits="userSpaceOnUse" width="2" height="1.25"><line x1="0" y1="0.6" x2="2" y2="0.6" stroke="#c9c9c9" stroke-width="0.12"/></pattern>
<pattern id="lose" patternUnits="userSpaceOnUse" x="${f(x0p)}" y="${f(y0p)}" width="${f(tile)}" height="${f(tile)}"><path d="M0 0H${f(tile)}M0 0V${f(tile)}" stroke="#cfcfcf" stroke-width="0.1" fill="none"/></pattern>
<pattern id="roja" patternUnits="userSpaceOnUse" width="1.4" height="1.4"><circle cx="0.7" cy="0.7" r="0.2" fill="#9a9a9a"/></pattern>
<pattern id="rampa" patternUnits="userSpaceOnUse" width="1.1" height="1.1" patternTransform="rotate(90)"><line x1="0" y1="0" x2="0" y2="1.1" stroke="#777" stroke-width="0.12"/></pattern>
<pattern id="espejo" patternUnits="userSpaceOnUse" width="0.9" height="0.9" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="0.9" stroke="#fff" stroke-width="0.32"/></pattern>
</defs>`;

  /* ── 1. pisos ── */
  const poly = (k, fill, extra) => `<polygon points="${pts(PL[k])}" fill="${fill}" ${extra || ''}/>`;
  svg += poly('hall', '#fff') + poly('hall', 'url(#alf)');
  svg += poly('access', '#fff');
  svg += poly('dance', '#fff') + poly('dance', 'url(#pista)');
  svg += poly('tile', '#fff') + poly('tile', 'url(#lose)');
  svg += poly('red', '#e3e3e3') + poly('red', 'url(#roja)') + poly('redRamp', '#e9e9e9');
  for (const k of ['plat1', 'plat2', 'north']) svg += poly(k, '#eaeaea');
  svg += poly('stage', '#d9d9d9');
  // rampas: líneas en el sentido de la pendiente + flecha
  const clipId = k => 'cl' + k;
  let ramps = '';
  const ramp = (k, dir) => {
    const pp = PL[k]; ramps += `<clipPath id="${clipId(k)}"><polygon points="${pts(pp)}"/></clipPath>`;
    const cx = pp.reduce((a, p) => a + p[0], 0) / pp.length, cz = pp.reduce((a, p) => a + p[1], 0) / pp.length;
    let g = `<g clip-path="url(#${clipId(k)})" stroke="#666" stroke-width="0.14">`;
    const perp = [-dir[1], dir[0]];
    for (let o = -8; o <= 8; o += 0.35) { const a = [cx + perp[0] * o - dir[0] * 8, cz + perp[1] * o - dir[1] * 8], b = [cx + perp[0] * o + dir[0] * 8, cz + perp[1] * o + dir[1] * 8]; g += `<line x1="${f(X(a[0]))}" y1="${f(Y(a[1]))}" x2="${f(X(b[0]))}" y2="${f(Y(b[1]))}"/>`; }
    ramps += g + '</g>';
    ramps += `<polygon points="${pts(pp)}" fill="none" stroke="${INK}" stroke-width="0.3"/>`;
    // flecha de subida
    const a = [cx - dir[0] * 0.6, cz - dir[1] * 0.6], b = [cx + dir[0] * 0.6, cz + dir[1] * 0.6];
    const ax = X(b[0]), ay = Y(b[1]), ang = Math.atan2(Y(b[1]) - Y(a[1]), X(b[0]) - X(a[0]));
    ramps += `<g stroke="${INK}" stroke-width="0.35" fill="${INK}"><line x1="${f(X(a[0]))}" y1="${f(Y(a[1]))}" x2="${f(ax)}" y2="${f(ay)}"/><polygon stroke="none" points="${f(ax)},${f(ay)} ${f(ax - 1.4 * Math.cos(ang - 0.45))},${f(ay - 1.4 * Math.sin(ang - 0.45))} ${f(ax - 1.4 * Math.cos(ang + 0.45))},${f(ay - 1.4 * Math.sin(ang + 0.45))}"/></g>`;
  };
  ramp('entryRamp', [0, 1]); ramp('whiteRamp', [0, 1]); ramp('redRamp', [1, 0]);
  svg += ramps;

  /* ── 2. mezanine (punteado) y cambios de nivel ── */
  svg += `<polygon points="${pts(PL.mezz)}" fill="none" stroke="${INK}" stroke-width="0.4" stroke-dasharray="1.6 0.9"/>`;
  for (const r of D.levels) svg += `<line x1="${f(X(r[0]))}" y1="${f(Y(r[1]))}" x2="${f(X(r[2]))}" y2="${f(Y(r[3]))}" stroke="${INK}" stroke-width="0.4" stroke-linecap="butt"/>`;
  for (const r of D.levels) { const a = [X(r[0]), Y(r[1])], b = [X(r[2]), Y(r[3])], L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / L * 0.6, ny = (b[0] - a[0]) / L * 0.6;
    fillPoly(solid, [[a[0] + nx, a[1] + ny], [b[0] + nx, b[1] + ny], [b[0] - nx, b[1] - ny], [a[0] - nx, a[1] - ny]], nextId++); }

  /* ── 3. mobiliario fijo ── */
  // jardinera y muro de espejitos (a lo largo del muro oriente, de la puerta al mural)
  { const z0 = 1.03, z1 = 10.4, q = [[eastX(z0) - 0.99, z0], [eastX(z0) - 0.53, z0], [eastX(z1) - 0.53, z1], [eastX(z1) - 0.99, z1]];
    svg += `<polygon points="${pts(q)}" fill="#fff" stroke="${INK}" stroke-width="0.22"/>`;
    svg += `<line x1="${f(X(eastX(z0) - 0.5))}" y1="${f(Y(z0))}" x2="${f(X(eastX(z1) - 0.5))}" y2="${f(Y(z1))}" stroke="${GR}" stroke-width="0.18"/>`;
    fillPoly(solid, toMM(q), nextId++); }
  // biombos
  for (const [a, b] of [[P.redS, P.redBack], [[12.55, 37.2], [13.6, 38.0]]]) svg += `<line x1="${f(X(a[0]))}" y1="${f(Y(a[1]))}" x2="${f(X(b[0]))}" y2="${f(Y(b[1]))}" stroke="${INK}" stroke-width="0.7"/>`;
  // barra: mostrador a 1.25 m del muro de la barra, 0.62 m de fondo
  let barra = null;
  { const a = P.barWallS, b = P.barWallN, n0 = nrm(a, b), inw = inPoly(hall, ...shiftP(lerp(a, b, 0.5), n0, 0.5).map((v, i) => v)) ? 1 : -1, n = [n0[0] * inw, n0[1] * inw];
    const c0 = shiftP(lerp(a, b, 0.52), n, 1.25), c1 = shiftP(lerp(a, b, 0.92), n, 1.25), u = [(c1[0] - c0[0]) / dist(c0, c1), (c1[1] - c0[1]) / dist(c0, c1)];
    const e0 = shiftP(c0, u, -0.1), e1 = shiftP(c1, u, 0.1), q = [shiftP(e0, n, 0.13), shiftP(e1, n, 0.13), shiftP(e1, n, -0.49), shiftP(e0, n, -0.49)];
    svg += `<polygon points="${pts(q)}" fill="#fff" stroke="${INK}" stroke-width="0.4"/>`;
    fillPoly(solid, toMM(q), nextId++);
    barra = { c: [X(((q[0][0] + q[2][0]) / 2)), Y(((q[0][1] + q[2][1]) / 2))], len: dist(e0, e1) * SC, ang: Math.atan2(-(e1[1] - e0[1]), e1[0] - e0[0]) * 180 / Math.PI }; }
  // escalera al mezanine
  { const z0 = 12.8, z1 = PL.mezz[0][1], sx0 = z => eastX(z) - 0.05 - 1.3, sx1 = z => eastX(z) - 0.05, q = [[sx0(z0), z0], [sx1(z0), z0], [sx1(z1), z1], [sx0(z1), z1]];
    svg += `<polygon points="${pts(q)}" fill="#fff" stroke="${INK}" stroke-width="0.3"/>`;
    for (let k = 1; k < 13; k++) { const z = z0 + (z1 - z0) * k / 13; svg += `<line x1="${f(X(sx0(z)))}" y1="${f(Y(z))}" x2="${f(X(sx1(z)))}" y2="${f(Y(z))}" stroke="${INK}" stroke-width="0.14"/>`; }
    const xm = (sx0(14.8) + sx1(14.8)) / 2 + 0.25, ya = Y(z0 + 0.5), yb2 = Y(z1 - 0.3);
    svg += `<g stroke="${INK}" stroke-width="0.4" fill="${INK}"><line x1="${f(X(xm))}" y1="${f(ya)}" x2="${f(X(xm))}" y2="${f(yb2 + 1)}"/><polygon stroke="none" points="${f(X(xm))},${f(yb2)} ${f(X(xm) - 1)},${f(yb2 + 1.8)} ${f(X(xm) + 1)},${f(yb2 + 1.8)}"/></g>`;
    const tx = X(xm - 0.55), ty = Y((z0 + z1) / 2);
    svg += `<text transform="translate(${f(tx)} ${f(ty)}) rotate(-90)" text-anchor="middle" font-size="1.9" font-weight="bold" fill="${INK}" dominant-baseline="central">Escalera · sube</text>`;
    fillPoly(solid, toMM(q), nextId++); }
  // columnas (de espejo = 0.4 m; blancas = 0.32 m) a partir de los obstáculos del producto
  for (const o of D.obs) {
    if (!/columna/.test(o.label)) continue;
    const mirror = (o.x2 - o.x1) > 0.35, cx = (o.x1 + o.x2) / 2, cz = (o.z1 + o.z2) / 2, s = Math.max((o.x2 - o.x1) * SC, 2.2);
    svg += `<rect x="${f(X(cx) - s / 2)}" y="${f(Y(cz) - s / 2)}" width="${f(s)}" height="${f(s)}" fill="${mirror ? '#8a8a8a' : '#fff'}" stroke="${INK}" stroke-width="0.3"/>`;
    if (mirror) svg += `<rect x="${f(X(cx) - s / 2)}" y="${f(Y(cz) - s / 2)}" width="${f(s)}" height="${f(s)}" fill="url(#espejo)"/>`;
    fillPoly(solid, [[X(cx) - s / 2 - 0.4, Y(cz) - s / 2 - 0.4], [X(cx) + s / 2 + 0.4, Y(cz) - s / 2 - 0.4], [X(cx) + s / 2 + 0.4, Y(cz) + s / 2 + 0.4], [X(cx) - s / 2 - 0.4, Y(cz) + s / 2 + 0.4]], nextId++);
  }

  /* ── 4. muros: ventanales, puerta y contorno ── */
  svg += `<polygon points="${pts(hall)}" fill="none" stroke="${INK}" stroke-width="1.1" stroke-linejoin="miter"/>`;
  const win = (a, b) => {
    const L = dist(a, b), n = Math.max(1, Math.round(L / 1.45)), A = [X(a[0]), Y(a[1])], B = [X(b[0]), Y(b[1])];
    let g = `<line x1="${f(A[0])}" y1="${f(A[1])}" x2="${f(B[0])}" y2="${f(B[1])}" stroke="#fff" stroke-width="0.62"/><line x1="${f(A[0])}" y1="${f(A[1])}" x2="${f(B[0])}" y2="${f(B[1])}" stroke="${INK}" stroke-width="0.15"/>`;
    const nn = nrm(a, b);
    for (let i = 0; i <= n; i++) { const p = lerp(a, b, i / n), px = X(p[0]), py = Y(p[1]), dx = nn[0] * 0.33, dy = -nn[1] * 0.33; g += `<line x1="${f(px - dx)}" y1="${f(py - dy)}" x2="${f(px + dx)}" y2="${f(py + dy)}" stroke="${INK}" stroke-width="0.25"/>`; }
    return g;
  };
  // el tramo recto w1→w2 queda como una sola ventana continua
  svg += win(P.barWinN, P.w1) + win(P.w1, P.w2) + win(P.w2, P.stC) + win(P.stC, P.s1);
  // muro de acceso: cristal desde s1 hasta la puerta y puerta (hueco) entre el 42 % y el 74 % del muro sur
  const dA = lerp(P.s1, P.s2, 0.42), dB = lerp(P.s1, P.s2, 0.74);
  svg += win(P.s1, dA);
  svg += `<line x1="${f(X(dA[0]))}" y1="${f(Y(dA[1]))}" x2="${f(X(dB[0]))}" y2="${f(Y(dB[1]))}" stroke="#fff" stroke-width="1.5"/>`;
  for (const p of [dA, dB]) svg += `<line x1="${f(X(p[0]))}" y1="${f(Y(p[1]) - 1.2)}" x2="${f(X(p[0]))}" y2="${f(Y(p[1]) + 1.2)}" stroke="${INK}" stroke-width="0.5"/>`;
  svg += `<line x1="${f(X(dA[0]))}" y1="${f(Y(dA[1]))}" x2="${f(X(dB[0]))}" y2="${f(Y(dB[1]))}" stroke="${INK}" stroke-width="0.14" stroke-dasharray="0.8 0.6"/>`;
  const doorMid = lerp(dA, dB, 0.5);

  /* ── 5. objetos y mesas ── */
  const SHORT = { 'dj-completo': 'DJ', 'cabina-dj': 'DJ', 'equipo-dj': 'Equipo DJ', 'bocina': 'Bocina', 'mesa-dulces': 'Mesa de dulces', 'mesa-pastel': 'Pastel', 'trono': 'Trono', 'mesa-plateada': 'Mesa plateada', 'letras-xv': 'Letras XV', 'periquera': 'Periquera', 'periquera-2': 'Periquera', 'periquera-sola': 'Periquera', 'banco-alto': 'Banco', 'coctelera-negra': 'Coctel', 'sala-lounge': 'Sala lounge', 'sillon-lounge': 'Sillón', 'puff': 'Puff', 'mesa-centro': 'Centro', 'alfombra-roja': 'Alfombra roja', 'biombo-celosia': 'Biombo', 'barril': 'Barril', 'futbolito': 'Futbolito', 'hockey': 'Hockey', 'photobooth-tv': 'Cabina de fotos' };
  const shortName = p => SHORT[p.type] || p.label.replace(/\s*\(.*\)/, '').split(' ').slice(0, 2).join(' ');
  const dash = piso => (piso > 0 ? ' stroke-dasharray="1.1 0.7"' : '');
  const propIds = [];
  for (const p of D.props) {
    const mm = toMM(p.poly), id = nextId++; propIds.push(id);
    if (p.flat) { svg += `<polygon points="${ptsMM(mm)}" fill="url(#rampa)" stroke="${GR}" stroke-width="0.2"${dash(p.piso)}/>`; continue; }
    svg += `<polygon points="${ptsMM(mm)}" fill="#e4e4e4" stroke="${INK}" stroke-width="0.28"${dash(p.piso)}/>`;
    fillPoly(solid, mm, id);
  }
  const tabIds = [];
  for (const t of D.tables) {
    const id = nextId++; tabIds.push(id);
    const d = dash(t.piso);
    for (const c of t.chairs) { const mm = toMM(c); svg += `<polygon points="${ptsMM(mm)}" fill="#fff" stroke="${INK}" stroke-width="0.17"${d}/>`; fillPoly(solid, mm, id); }
    if (t.body.round) { const r = t.body.r * SC; svg += `<circle cx="${f(X(t.body.c[0]))}" cy="${f(Y(t.body.c[1]))}" r="${f(r)}" fill="#fff" stroke="${INK}" stroke-width="0.35"${d}/>`; fillPoly(solid, rectPts(X(t.x), Y(t.z), 2 * r, 2 * r, 0), id); }
    else { const mm = toMM(t.body.pts); svg += `<polygon points="${ptsMM(mm)}" fill="#fff" stroke="${INK}" stroke-width="0.4"${d}/>`; fillPoly(solid, mm, id); }
  }
  // números de mesa (sobre todo)
  let nums = '';
  for (const t of D.tables) {
    const cx = X(t.x), cy = Y(t.z), minD = (t.shape === 'round' ? t.w : Math.min(t.w, t.d)) * SC, long = (t.shape === 'round' ? t.w : Math.max(t.w, t.d)) * SC;
    const txt = String(t.num);
    if (!t.principal) {
      const fs = Math.max(3.2, Math.min(6.4, minD * 0.66 / (txt.length > 1 ? 1 : 0.9)));
      nums += `<text x="${f(cx)}" y="${f(cy + fs * 0.36)}" text-anchor="middle" font-size="${f(fs)}" font-weight="bold" fill="${NUM}">${txt}</text>`;
      markLab(cx, cy, tw(txt, fs, true), fs * 0.8, 0, 0.3);
    } else {
      // número + «Principal» a lo largo del eje largo de la mesa
      const horizontal = t.shape === 'round' ? true : (t.w >= t.d ? Math.abs(Math.cos(t.angle * Math.PI / 180)) >= 0.7071 : Math.abs(Math.sin(t.angle * Math.PI / 180)) >= 0.7071);
      const fsN = Math.max(3, Math.min(5.2, minD * 0.7)), word = 'Principal', fsW = Math.min(2.1, Math.max(1.4, minD * 0.34));
      const along = Math.max(long, 1), wW = tw(word, fsW, true, 0.1), tot = tw(txt, fsN, true) + wW + 3;
      if (horizontal) {
        const k = tot > long ? (long - 1) / tot : 1, nW = tw(txt, fsN * k, true), x0 = cx - (nW + wW * k + 3 * k) / 2;
        nums += `<text x="${f(x0 + nW / 2)}" y="${f(cy + fsN * k * 0.36)}" text-anchor="middle" font-size="${f(fsN * k)}" font-weight="bold" fill="${NUM}">${txt}</text>`;
        nums += `<text x="${f(x0 + nW + 3 * k + wW * k / 2)}" y="${f(cy + fsW * k * 0.36)}" text-anchor="middle" font-size="${f(fsW * k)}" font-weight="bold" letter-spacing="0.1" fill="${INK}">${word}</text>`;
      } else {
        const nH = fsN * 0.8, k = (nH + wW + 3) > long ? (long - 1) / (nH + wW + 3) : 1, top = cy - (nH * k + wW * k + 3 * k) / 2;
        nums += `<text x="${f(cx)}" y="${f(top + nH * k / 2 + fsN * k * 0.36)}" text-anchor="middle" font-size="${f(fsN * k)}" font-weight="bold" fill="${NUM}">${txt}</text>`;
        nums += `<text transform="translate(${f(cx)} ${f(top + nH * k + 3 * k + wW * k / 2)}) rotate(-90)" text-anchor="middle" font-size="${f(fsW * k)}" font-weight="bold" letter-spacing="0.1" fill="${INK}" dominant-baseline="central">${word}</text>`;
      }
    }
  }
  svg += nums;
  // rótulos de objetos: dentro de la huella (alineados a su eje largo) o, si no caben, pegados por fuera
  let plab = '';
  D.props.forEach((p, i) => {
    if (p.flat) return;
    const own = propIds[i], c = [X(p.x), Y(p.z)], name = shortName(p);
    const ax = (p.w >= p.d ? p.angle : p.angle + 90), norm = a => { a = ((a % 360) + 360) % 360; if (a > 90 && a <= 270) a -= 180; if (a > 270) a -= 360; return a; };
    // eje largo en pantalla: x local → (cos a, sin a) con y hacia abajo, o sea rotate(a) de SVG
    const screenAng = norm(ax);
    const words = name.split(' '), variants = [[name]]; if (words.length > 1) { const h = Math.ceil(words.length / 2); variants.push([words.slice(0, h).join(' '), words.slice(h).join(' ')]); }
    const place = (cx, cy, lines, fs, a, bold) => {
      const w = Math.max(...lines.map(l => tw(l, fs, bold))), h = lines.length * fs * 1.08;
      let g = `<g transform="translate(${f(cx)} ${f(cy)}) rotate(${f(a)})" text-anchor="middle" font-size="${f(fs)}" fill="${INK}" paint-order="stroke" stroke="#fff" stroke-width="0.5" stroke-linejoin="round"${bold ? ' font-weight="bold"' : ''}>`;
      lines.forEach((l, k) => { g += `<text y="${f((k - (lines.length - 1) / 2) * fs * 1.08 + fs * 0.35)}">${esc(l)}</text>`; });
      markLab(cx, cy, w, h, a, 0.25); return g + '</g>';
    };
    for (const fs of [2.5, 2.2, 1.9, 1.65]) for (const lines of variants) for (const a of [screenAng, 0, 90]) {
      const w = Math.max(...lines.map(l => tw(l, fs, false))) + 0.4, h = lines.length * fs * 1.08 + 0.3;
      if (fits(c[0], c[1], w, h, a, own)) { plab += place(c[0], c[1], lines, fs, a); return; }
    }
    // por fuera: el sitio libre más cercano
    for (const fs of [2.2, 1.9, 1.65]) { const lines = [name], w = tw(name, fs, false) + 0.4, h = fs * 1.1 + 0.3, rr = Math.hypot(p.w, p.d) * SC / 2;
      for (let r = 0.8; r <= 14; r += 0.6) for (let k = 0; k < 24; k++) for (const a of [0, 90]) {
        const th = k * Math.PI / 12, ex = (a === 0 ? w : h) / 2, ey = (a === 0 ? h : w) / 2, dd = rr + 0.6 + r * 0.5, px = c[0] + Math.cos(th) * (dd + ex * Math.abs(Math.cos(th))), py = c[1] + Math.sin(th) * (dd + ey * Math.abs(Math.sin(th)));
        if (fits(px, py, w, h, a, undefined)) { plab += place(px, py, lines, fs, a); return; }
      } }
  });
  svg += plab;

  /* ── 6. rótulos de zona y de orientación ── */
  const gridOf = polys => { const g = new Uint8Array(GW * GH); polys.forEach(p => fillPoly(g, toMM(p), 1)); return g; };
  const labelIn = (text, polys, o) => {
    const zone = gridOf(polys), all = polys.flat();
    const bx0 = Math.min(...all.map(p => X(p[0]))), bx1 = Math.max(...all.map(p => X(p[0]))), by0 = Math.min(...all.map(p => Y(p[1]))), by1 = Math.max(...all.map(p => Y(p[1])));
    const cen = polys.reduce((a, p) => { const c = p.reduce((s, q) => [s[0] + q[0] / p.length, s[1] + q[1] / p.length], [0, 0]); return [a[0] + c[0] / polys.length, a[1] + c[1] / polys.length]; }, [0, 0]);
    const cm = [X(cen[0]), Y(cen[1])];
    for (const fs of o.sizes) {
      const w = tw(text, fs, true, o.ls) + 5, h = fs * 0.95 + 3.5; // margen para no tocar mesas, sillas ni objetos
      let best = null, bd = 1e9;
      for (const a of o.angles) for (let y = by0; y <= by1; y += 0.8) for (let x = bx0; x <= bx1; x += 0.8) {
        const d = Math.hypot(x - (o.near ? o.near[0] : cm[0]), y - (o.near ? o.near[1] : cm[1])) + (a === 0 ? 0 : (o.angPenalty || 3));
        if (d < bd && fits(x, y, w, h, a, undefined, zone)) { bd = d; best = [x, y, a]; }
      }
      if (best) {
        markLab(best[0], best[1], w, h, best[2], 0.5);
        return `<text transform="translate(${f(best[0])} ${f(best[1])}) rotate(${f(best[2])})" text-anchor="middle" font-size="${f(fs)}" font-weight="bold" letter-spacing="${o.ls}" fill="${o.fill || '#555'}" paint-order="stroke" stroke="#fff" stroke-width="0.7" stroke-linejoin="round"><tspan dy="${f(fs * 0.35)}">${esc(text)}</tspan></text>`;
      }
    }
    return '';
  };
  const edgeAngles = polys => { const r = []; polys.forEach(p => p.forEach((a, i) => { const b = p[(i + 1) % p.length]; if (dist(a, b) > 2) { let t = Math.atan2(-(b[1] - a[1]), b[0] - a[0]) * 180 / Math.PI; t = ((t % 180) + 180) % 180; if (t > 90) t -= 180; r.push(Math.round(t * 10) / 10); } })); return [0, 90, -90, ...r.filter(t => Math.abs(t) > 1 && Math.abs(Math.abs(t) - 90) > 1)]; };
  let zl = '';
  const cap = { ls: 0.5, fill: '#444' };
  zl += labelIn('ESCENARIO', [PL.stage], { sizes: [3.6, 3.1, 2.7, 2.3], ls: 0.6, angles: [-90, 0, 90], fill: INK });
  zl += labelIn('PLATAFORMAS', [PL.plat2, PL.north.length ? PL.plat1 : PL.plat1], { sizes: [2.8, 2.4, 2.0], ls: 0.5, angles: edgeAngles([PL.plat1]).concat([-90, 90]), fill: '#444' });
  zl += labelIn('PISTA DE BAILE', [PL.dance], { sizes: [3.2, 2.8, 2.4, 2.0], ls: 0.6, angles: [0, 90, -90, ...edgeAngles([PL.dance])], fill: '#444' });
  zl += labelIn('LOSETA', [PL.tile], { sizes: [3.4, 3.0, 2.6, 2.2, 1.9], ls: 0.7, angles: [0, 90, -90, ...edgeAngles([PL.tile])], fill: '#444' });
  zl += labelIn('ALFOMBRA', [PL.carpetB, PL.carpetA], { sizes: [3.2, 2.8, 2.4, 2.0], ls: 0.7, angles: [0, 90, -90], fill: '#444' });
  zl += labelIn('ZONA ROJA', [PL.red], { sizes: [3.0, 2.6, 2.2, 1.9], ls: 0.6, angles: [0, ...edgeAngles([PL.red])], fill: '#444' });
  // mezanine: dentro del contorno punteado si cabe; si no, por fuera (a la derecha del muro oriente)
  { const mz = labelIn('Mezanine, planta alta', [PL.mezz], { sizes: [2.2, 1.9, 1.7], ls: 0.15, angles: [-90, 90, ...edgeAngles([PL.mezz])], fill: INK });
    if (mz) zl += mz;
    else { const zc = 25, xx = X(eastX(zc) + 0.8) + 1.6, yy = Y(zc); zl += `<text transform="translate(${f(xx)} ${f(yy)}) rotate(-90)" text-anchor="middle" font-size="2.1" font-weight="bold" fill="${INK}">Mezanine, planta alta</text>`;
      zl += `<line x1="${f(X(eastX(zc) + 0.1))}" y1="${f(yy)}" x2="${f(xx + 1.2)}" y2="${f(yy)}" stroke="${INK}" stroke-width="0.2"/>`; } }
  svg += zl;
  // BARRA sobre el mostrador
  if (barra) { let a = ((barra.ang % 360) + 360) % 360; if (a > 90 && a <= 270) a -= 180; if (a > 270) a -= 360;
    svg += `<text transform="translate(${f(barra.c[0])} ${f(barra.c[1])}) rotate(${f(a)})" text-anchor="middle" font-size="3.4" font-weight="bold" letter-spacing="0.9" fill="${INK}"><tspan dy="1.2">BARRA</tspan></text>`; }
  // VENTANALES (fuera del muro poniente) y ESPEJOS (fuera del muro oriente)
  { const zc = (P.w1[1] + P.w2[1]) / 2; svg += `<text transform="translate(${f(X(P.w1[0]) - 3.3)} ${f(Y(zc + 1))}) rotate(-90)" text-anchor="middle" font-size="3.6" font-weight="bold" letter-spacing="1.2" fill="${INK}">VENTANALES</text>`; }
  { const zc = 9.0, xx = X(eastX(zc)) + 5.2; svg += `<text transform="translate(${f(xx)} ${f(Y(zc))}) rotate(90)" text-anchor="middle" font-size="3.6" font-weight="bold" letter-spacing="1.2" fill="${INK}">ESPEJOS</text>`; }
  // ENTRADA con flecha
  { const x = X(doorMid[0]), y = Y(doorMid[1]) + 2.2;
    svg += `<g fill="${INK}" stroke="${INK}"><line x1="${f(x)}" y1="${f(y + 5.2)}" x2="${f(x)}" y2="${f(y + 1.2)}" stroke-width="0.9"/><polygon stroke="none" points="${f(x)},${f(y)} ${f(x - 2.3)},${f(y + 3.4)} ${f(x + 2.3)},${f(y + 3.4)}"/></g>`;
    svg += `<text x="${f(x)}" y="${f(y + 10.4)}" text-anchor="middle" font-size="4.4" font-weight="bold" letter-spacing="1.3" fill="${INK}">ENTRADA</text>`; }

  /* ── 7. cuadro de datos (fuera del dibujo) ── */
  // zona libre a la izquierda de los ventanales (columna) y bajo la diagonal del muro (cartela)
  const colX0 = 8, colX1 = X(P.w1[0]) - 8.2, col = (s) => s;
  let tbl = '';
  const T = (x, y, s, fs, o) => { o = o || {}; return `<text x="${f(x)}" y="${f(y)}" font-size="${fs}"${o.b ? ' font-weight="bold"' : ''}${o.fill ? ` fill="${o.fill}"` : ` fill="${INK}"`}${o.ls ? ` letter-spacing="${o.ls}"` : ''}${o.anchor ? ` text-anchor="${o.anchor}"` : ''}>${esc(s)}</text>`; };
  const regulares = D.tables.filter(t => !t.principal).sort((a, b) => a.num - b.num), principales = D.tables.filter(t => t.principal);
  const grupos = [];
  for (const t of regulares) { const g = grupos[grupos.length - 1]; if (g && g.zone === t.zone && g.seats === t.seats && g.b === t.num - 1) { g.b = t.num; } else grupos.push({ a: t.num, b: t.num, zone: t.zone, seats: t.seats }); }
  const total = D.tables.reduce((s, t) => s + t.seats, 0);
  const plural = n => (n === 1 ? 'lugar' : 'lugares');
  const rows = [];
  for (const g of grupos) {
    if (g.a === g.b) rows.push([`Mesa ${g.a}`, `${g.zone} · ${g.seats} ${plural(g.seats)}`]);
    else rows.push([`Mesas ${g.a}–${g.b}`, `${g.zone} · ${g.seats} ${plural(g.seats)} c/u`]);
  }
  for (const t of principales) rows.push([`${t.num} · Principal`, `${t.zone !== 'alfombra' ? t.zone + ' · ' : ''}${t.seats} ${plural(t.seats)}`]);
  let y = 91;
  tbl += T(colX0, y, 'MESAS', 3, { b: 1, ls: 0.5 }); tbl += `<line x1="${colX0}" y1="${y + 1.6}" x2="${f(colX1)}" y2="${y + 1.6}" stroke="${INK}" stroke-width="0.35"/>`; y += 6.6;
  for (const r of rows) {
    tbl += T(colX0, y, r[0], 3.1, { b: 1, fill: NUM });
    tbl += T(colX0, y + 3.6, r[1], 2.7, { fill: '#222' });
    y += 9.2;
  }
  tbl += `<line x1="${colX0}" y1="${f(y - 4)}" x2="${f(colX1)}" y2="${f(y - 4)}" stroke="${INK}" stroke-width="0.2"/>`;
  tbl += T(colX0, y + 0.6, `${D.tables.length} ${D.tables.length === 1 ? 'mesa' : 'mesas'} · ${total} lugares`, 3.1, { b: 1 });
  y += 11;
  // simbología
  tbl += T(colX0, y, 'SIMBOLOGÍA', 3, { b: 1, ls: 0.5 }); tbl += `<line x1="${colX0}" y1="${y + 1.6}" x2="${f(colX1)}" y2="${y + 1.6}" stroke="${INK}" stroke-width="0.35"/>`; y += 7;
  const sw = 8, sym = [];
  const row = (draw, text) => { tbl += draw(colX0, y); tbl += T(colX0 + sw + 2.2, y + 1.1, text, 2.5); y += 6.2; };
  row((x, yy) => `<rect x="${x + 2}" y="${yy - 2}" width="4" height="4" fill="#fff" stroke="${INK}" stroke-width="0.35"/>` + [[x + 4, yy - 3.4, 2.2, 1], [x + 4, yy + 3.4, 2.2, 1], [x + 0.4, yy, 1, 2.2], [x + 7.6, yy, 1, 2.2]].map(c => `<rect x="${f(c[0] - c[2] / 2)}" y="${f(c[1] - c[3] / 2)}" width="${c[2]}" height="${c[3]}" fill="#fff" stroke="${INK}" stroke-width="0.17"/>`).join('') + `<text x="${x + 4}" y="${yy + 1.2}" text-anchor="middle" font-size="3.2" font-weight="bold" fill="${NUM}">1</text>`, 'Mesa numerada y sus sillas');
  row((x, yy) => `<rect x="${x}" y="${yy - 1.7}" width="${sw}" height="3.4" fill="#e4e4e4" stroke="${INK}" stroke-width="0.28"/>`, 'Objeto o mobiliario');
  row((x, yy) => `<rect x="${x + 2.6}" y="${yy - 1.4}" width="2.8" height="2.8" fill="#8a8a8a" stroke="${INK}" stroke-width="0.3"/><rect x="${x + 2.6}" y="${yy - 1.4}" width="2.8" height="2.8" fill="url(#espejo)"/>`, 'Columna de espejo');
  row((x, yy) => `<rect x="${x + 2.8}" y="${yy - 1.1}" width="2.2" height="2.2" fill="#fff" stroke="${INK}" stroke-width="0.3"/>`, 'Columna blanca');
  row((x, yy) => `<line x1="${x}" y1="${yy}" x2="${x + sw}" y2="${yy}" stroke="${INK}" stroke-width="0.4"/>`, 'Escalón o cambio de nivel');
  row((x, yy) => `<line x1="${x}" y1="${yy}" x2="${x + sw}" y2="${yy}" stroke="${INK}" stroke-width="0.4" stroke-dasharray="1.6 0.9"/>`, 'Mezanine (planta alta)');
  row((x, yy) => `<line x1="${x}" y1="${yy}" x2="${x + sw}" y2="${yy}" stroke="${INK}" stroke-width="1.1"/><line x1="${x}" y1="${yy}" x2="${x + sw}" y2="${yy}" stroke="#fff" stroke-width="0.62"/><line x1="${x}" y1="${yy}" x2="${x + sw}" y2="${yy}" stroke="${INK}" stroke-width="0.15"/>` + [0, 2.7, 5.3, 8].map(d => `<line x1="${x + d}" y1="${yy - 0.6}" x2="${x + d}" y2="${yy + 0.6}" stroke="${INK}" stroke-width="0.25"/>`).join(''), 'Ventanal');
  row((x, yy) => `<rect x="${x}" y="${yy - 1.7}" width="${sw}" height="3.4" fill="url(#rampa)" stroke="${INK}" stroke-width="0.3"/>`, 'Rampa (flecha: sube)');
  const legendEnd = y;
  svg += tbl;
  // cartela inferior
  let box = '';
  const bx = 8, by = 230, bw = 112, bh = PH - 8 - by;
  box += `<rect x="${bx}" y="${by}" width="${bw}" height="${bh}" fill="#fff" stroke="${INK}" stroke-width="0.5"/>`;
  box += T(bx + 3, by + 7, 'Salón de los Espejos · Plano de mesas', 5, { b: 1 });
  const ev = [meta.titulo, meta.fecha ? fmtFecha(meta.fecha) : ''].filter(Boolean);
  let by2 = by + 13.2;
  if (meta.titulo) { box += T(bx + 3, by2, meta.titulo, 4.2, { b: 1, fill: NUM }); by2 += 5.4; }
  if (meta.fecha) { box += T(bx + 3, by2, fmtFecha(meta.fecha), 3.4, {}); by2 += 4.6; }
  box += T(bx + 3, by2 + 0.4, `${D.tables.length} mesas · ${total} lugares`, 3.4, { b: 1 });
  // escala gráfica: barra de 5 m
  { const sx = bx + 3, sy = by + bh - 9.5, seg = SC;
    for (let i = 0; i < 5; i++) box += `<rect x="${f(sx + i * seg)}" y="${f(sy)}" width="${f(seg)}" height="1.7" fill="${i % 2 ? '#fff' : INK}" stroke="${INK}" stroke-width="0.25"/>`;
    for (let i = 0; i <= 5; i++) box += T(sx + i * seg, sy - 1.2, String(i), 2.3, { anchor: 'middle' });
    box += T(sx + 5 * seg + 2, sy - 1.2, 'm', 2.3);
    box += T(sx, sy + 5.2, 'Escala 1:150 (hoja carta, imprimir al 100 %)', 2.4, { fill: '#333' });
    box += T(bx + bw - 3, by + bh - 3.2, 'Jardines Club Hípico', 3.1, { b: 1, anchor: 'end' }); }
  svg += box;

  function fmtFecha(s) { const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s); if (!m) return s; const M = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre']; return Number(m[3]) + ' de ' + M[Number(m[2]) - 1] + ' de ' + m[1]; }

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${PW}mm" height="${PH}mm" viewBox="0 0 ${PW} ${PH}" font-family='${FONT}'>${defs}<rect width="${PW}" height="${PH}" fill="#fff"/>${svg}</svg>`;
}

/* ───────────── principal ───────────── */
(async () => {
  const [entrada, salida, nombreArg] = process.argv.slice(2);
  if (!entrada || !salida) { console.error('Uso: node scripts/plano-espejos.cjs <acomodo.json> <carpeta_salida> [nombre]'); process.exit(2); }
  const nombre = nombreArg || 'plano-espejos';
  const meta = leer(entrada);
  fs.mkdirSync(salida, { recursive: true });
  let srv = null;
  const vivo = await esperar(URL_BASE, 800).then(() => true, () => false);
  if (!vivo) { srv = spawn(process.execPath, ['scripts/dev.mjs'], { cwd: ROOT, env: Object.assign({}, process.env, { PORT: String(PORT) }), stdio: 'ignore' }); await esperar(URL_BASE, 40000); }
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    page.on('pageerror', e => console.error('Error en la página:', e.message));
    await page.goto(URL_BASE);
    await page.waitForFunction(() => window.encanto && window.JCHEspejos && window.JCHProps, null, { timeout: 60000 });
    const datos = await page.evaluate(`(${recoger.toString()})(${JSON.stringify(meta.layout)})`);
    for (const w of datos.warnings) console.error('AVISO: ' + w);
    const svg = await page.evaluate(`(${dibujar.toString()})(${JSON.stringify(datos)}, ${JSON.stringify({ titulo: meta.titulo, fecha: meta.fecha })})`);
    const svgFile = path.join(salida, nombre + '.svg');
    fs.writeFileSync(svgFile, '<?xml version="1.0" encoding="UTF-8"?>\n' + svg + '\n');
    fs.writeFileSync(path.join(salida, nombre + '.datos.json'), JSON.stringify({ tables: datos.tables.map(t => ({ num: t.num, x: t.x, z: t.z, seats: t.seats, principal: t.principal, zona: t.zone, dentro: t.dentro })), props: datos.props.map(p => ({ type: p.type, x: p.x, z: p.z })), avisos: datos.warnings }, null, 1));
    const html = `<!doctype html><meta charset="utf-8"><style>@page{size:8.5in 11in;margin:0}html,body{margin:0;padding:0;background:#fff;width:8.5in;height:11in;overflow:hidden}svg{display:block;width:8.5in;height:11in}</style>${svg}`;
    const p2 = await browser.newPage({ viewport: { width: 816, height: 1056 }, deviceScaleFactor: 2550 / 816 });
    await p2.setContent(html);
    await p2.screenshot({ path: path.join(salida, nombre + '.png'), clip: { x: 0, y: 0, width: 816, height: 1056 } });
    await p2.pdf({ path: path.join(salida, nombre + '.pdf'), width: '8.5in', height: '11in', printBackground: true, margin: { top: 0, right: 0, bottom: 0, left: 0 }, preferCSSPageSize: true });
    console.log('Listo: ' + ['svg', 'pdf', 'png'].map(e => path.join(salida, nombre + '.' + e)).join(', ') + (datos.warnings.length ? ' (con ' + datos.warnings.length + ' aviso(s))' : ''));
  } finally { await browser.close(); if (srv) srv.kill(); }
})().catch(e => { console.error(e.message || e); process.exit(1); });
