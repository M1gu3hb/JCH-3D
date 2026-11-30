/* JCH 3D · Catálogo de objetos del evento (mobiliario, juegos, DJ, dulces, lounge…).
 *
 * Cada objeto es un THREE.Group con el origen en el centro de su huella, a nivel de piso.
 * Hay dos clases:
 *   · GLB: modelos generados con Meshy y optimizados con Blender (public/assets/props/*.glb).
 *   · Procedurales: construidos aquí con geometría de Three.js (recoloreables y muy ligeros).
 *
 * El modelo del salón se dibuja con model.scale.z = -1 (espejo en Z). Para que los objetos
 * no salgan reflejados (texto al revés, perillas del lado contrario), todo el contenido va
 * dentro de un grupo interior con scale.z = -1: dentro de él las coordenadas son las normales
 * (X derecha, Y arriba, Z hacia el frente del objeto).
 */
(() => {
'use strict';
const T = window.THREE;
const BASE = '/assets/props/';
const TEX = '/assets/textures/';
const glbCache = new Map();
const texCache = new Map();
const rad = T.MathUtils.degToRad;

/* ───────────────────────── utilidades ───────────────────────── */
function shared(o) { o.userData.shared = true; return o; }
function mat(color, extra = {}) { return new T.MeshStandardMaterial({ color, roughness: 0.7, ...extra }); }
function add(parent, geo, material, x = 0, y = 0, z = 0, name = '') {
  const m = new T.Mesh(geo, material);
  m.position.set(x, y, z); m.castShadow = true; m.receiveShadow = true; m.name = name;
  parent.add(m); return m;
}
const box = (p, w, h, d, m, x, y, z, name) => add(p, new T.BoxGeometry(w, h, d), m, x, y, z, name);
const cyl = (p, rt, rb, h, m, x, y, z, seg = 24, name) => add(p, new T.CylinderGeometry(rt, rb, h, seg), m, x, y, z, name);
function rod(p, a, b, r, m) {
  const va = new T.Vector3(...a), vb = new T.Vector3(...b);
  const o = add(p, new T.CylinderGeometry(r, r, va.distanceTo(vb), 8), m);
  o.position.copy(va).add(vb).multiplyScalar(0.5);
  o.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), vb.clone().sub(va).normalize());
  return o;
}
function roundedRect(w, h, r) {
  const s = new T.Shape(), x = -w / 2, y = -h / 2;
  s.moveTo(x + r, y); s.lineTo(x + w - r, y); s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r); s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h); s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r); s.quadraticCurveTo(x, y, x + r, y);
  return s;
}
/** Caja con aristas redondeadas (planta redondeada extruida en altura). */
function softBox(p, w, h, d, r, m, x, y, z) {
  const g = new T.ExtrudeGeometry(roundedRect(w, d, Math.min(r, w / 2 - 0.001, d / 2 - 0.001)),
    { depth: h, bevelEnabled: true, bevelThickness: r * 0.5, bevelSize: r * 0.5, bevelSegments: 3, curveSegments: 6 });
  g.rotateX(-Math.PI / 2); g.translate(0, -h / 2, 0);
  return add(p, g, m, x, y, z);
}
function texture(file, onLoad) {
  if (!texCache.has(file)) {
    const t = shared(new T.TextureLoader().load(TEX + file, () => listeners.forEach(fn => fn())));
    t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
    texCache.set(file, t);
  }
  return texCache.get(file);
}
function canvasTexture(key, w, h, draw) {
  if (!texCache.has(key)) {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    const t = shared(new T.CanvasTexture(c)); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
    texCache.set(key, t);
  }
  return texCache.get(key);
}
/** Avisos de “algo terminó de cargar, vuelve a dibujar”. */
const listeners = new Set();
function onAssetLoad(fn) { listeners.add(fn); return () => listeners.delete(fn); }

function loadGLB(file) {
  if (!glbCache.has(file)) {
    glbCache.set(file, new Promise((resolve, reject) => {
      if (!T.GLTFLoader) { reject(Error('Falta el cargador de modelos 3D')); return; }
      const loader = new T.GLTFLoader();
      if (T.MeshoptDecoder) loader.setMeshoptDecoder(T.MeshoptDecoder);
      loader.load(BASE + file, gltf => {
        gltf.scene.traverse(o => {
          if (!o.isMesh) return;
          o.castShadow = true; o.receiveShadow = true; shared(o.geometry);
          for (const m of Array.isArray(o.material) ? o.material : [o.material]) {
            shared(m); if (m.map) { shared(m.map); m.map.anisotropy = 4; }
          }
        });
        resolve(gltf.scene);
      }, undefined, () => reject(Error('No se pudo cargar ' + file)));
    }));
    glbCache.get(file).catch(() => {});
  }
  return glbCache.get(file);
}
/** Inserta un GLB en `parent`; mientras carga muestra una caja translúcida del tamaño de la huella. */
function glb(parent, file, def, opts = {}) {
  const ghostMat = new T.MeshStandardMaterial({ color: 0xcfd6d2, transparent: true, opacity: 0.35, roughness: 1 });
  const ghost = new T.Mesh(new T.BoxGeometry(def.w, def.h, def.d), ghostMat);
  ghost.position.set(opts.x || 0, (opts.y || 0) + def.h / 2, opts.z || 0); ghost.name = 'Cargando ' + def.label;
  parent.add(ghost);
  loadGLB(file).then(scene => {
    parent.remove(ghost); ghost.geometry.dispose(); ghostMat.dispose();
    const inst = scene.clone(true);
    inst.position.set(opts.x || 0, opts.y || 0, opts.z || 0);
    if (opts.rotY) inst.rotation.y = opts.rotY;
    if (opts.scale) inst.scale.setScalar(opts.scale);
    inst.name = def.label;
    parent.add(inst); parent.userData.loaded = true;
    listeners.forEach(fn => fn(parent));
  }).catch(() => { ghostMat.color.set(0xd9a0a0); ghost.name = 'No se pudo cargar ' + def.label; listeners.forEach(fn => fn(parent)); });
}

/* ───────────────── texturas de la celosía de hojas (patrón real del salón) ───────────────── */
function celosiaMask() {
  if (!texCache.has('celosia-mask')) {
    const t = shared(new T.TextureLoader().load(TEX + 'celosia.png', () => listeners.forEach(fn => fn())));
    t.colorSpace = T.NoColorSpace; t.anisotropy = 4;
    texCache.set('celosia-mask', t);
  }
  return texCache.get('celosia-mask');
}
/** Panel calado: `front` es el color de la celosía; detrás va un fondo liso o luminoso. */
function celosiaPanel(parent, w, h, frontColor, backColor, opts = {}) {
  const g = new T.Group(); parent.add(g);
  const back = mat(backColor, opts.glow ? { emissive: backColor, emissiveIntensity: opts.glow, roughness: 0.9 } : { roughness: 0.9 });
  add(g, new T.PlaneGeometry(w, h), back, 0, h / 2, -0.012).material.side = T.DoubleSide;
  const front = mat(frontColor, { alphaMap: celosiaMask(), alphaTest: 0.5, transparent: false, side: T.DoubleSide, roughness: 0.55 });
  add(g, new T.PlaneGeometry(w, h), front, 0, h / 2, 0.012);
  add(g, new T.PlaneGeometry(w, h), front, 0, h / 2, -0.03);
  // marco
  const fm = mat(frontColor, { roughness: 0.55 }), b = 0.04;
  box(g, w, b, 0.06, fm, 0, b / 2, 0); box(g, w, b, 0.06, fm, 0, h - b / 2, 0);
  box(g, b, h, 0.06, fm, -w / 2 + b / 2, h / 2, 0); box(g, b, h, 0.06, fm, w / 2 - b / 2, h / 2, 0);
  return g;
}

/* ───────────────────────── objetos procedurales ───────────────────────── */
function altoBanco(parent, color, x = 0, z = 0, rotY = 0) {
  const g = new T.Group(); g.position.set(x, 0, z); g.rotation.y = rotY; parent.add(g);
  const m = mat(color, { roughness: 0.45 }), cushion = mat(0xfaf8f1, { roughness: 0.9 });
  const s = 0.17, seatY = 0.76;
  for (const [lx, lz] of [[-s, -s], [s, -s], [-s, s], [s, s]]) rod(g, [lx * 1.12, 0, lz * 1.12], [lx, seatY, lz], 0.014, m);
  for (const y of [0.22, 0.48]) {
    const k = 1.12 - 0.12 * (y / seatY);
    rod(g, [-s * k, y, -s * k], [s * k, y, -s * k], 0.011, m); rod(g, [-s * k, y, s * k], [s * k, y, s * k], 0.011, m);
    rod(g, [-s * k, y, -s * k], [-s * k, y, s * k], 0.011, m); rod(g, [s * k, y, -s * k], [s * k, y, s * k], 0.011, m);
  }
  box(g, 0.38, 0.03, 0.38, m, 0, seatY, 0); softBox(g, 0.36, 0.045, 0.36, 0.02, cushion, 0, seatY + 0.04, 0);
  // respaldo bajo tipo Tiffany
  for (const lx of [-s, s]) rod(g, [lx, seatY, -s], [lx, seatY + 0.36, -s - 0.02], 0.014, m);
  for (const y of [0.14, 0.25, 0.36]) rod(g, [-s, seatY + y, -s - 0.012], [s, seatY + y, -s - 0.012], y === 0.36 ? 0.017 : 0.011, m);
  for (const lx of [-0.085, 0, 0.085]) rod(g, [lx, seatY + 0.14, -s - 0.012], [lx, seatY + 0.36, -s - 0.016], 0.008, m);
  return g;
}
function mesaAlta(parent, color, top = 0.7) {
  const m = mat(color, { roughness: 0.4 });
  cyl(parent, top / 2, top / 2, 0.035, m, 0, 1.085, 0, 40, 'Tablero de periquera');
  cyl(parent, 0.035, 0.035, 1.03, m, 0, 0.55, 0, 16);
  cyl(parent, 0.05, 0.24, 0.05, m, 0, 0.035, 0, 32); cyl(parent, 0.24, 0.25, 0.012, m, 0, 0.006, 0, 32);
}
function sofa(parent, w, color, opts = {}) {
  const m = mat(color, { roughness: 0.62 }), dark = mat(0x2c2b2b, { roughness: 0.5 });
  const d = 0.82, seatH = 0.42, backH = 0.74, arm = opts.arms === false ? 0 : 0.16;
  softBox(parent, w, 0.28, d, 0.05, m, 0, 0.2, 0);
  softBox(parent, w, backH - 0.1, 0.2, 0.05, m, 0, (backH + 0.1) / 2, -d / 2 + 0.1);
  if (arm) for (const s of [-1, 1]) softBox(parent, arm, 0.52, d, 0.045, m, s * (w / 2 - arm / 2), 0.32, 0);
  const n = Math.max(1, Math.round((w - 2 * arm) / 0.72)), cw = (w - 2 * arm - 0.02) / n;
  for (let i = 0; i < n; i++) softBox(parent, cw - 0.02, 0.13, d - 0.24, 0.04, m, -w / 2 + arm + 0.01 + cw * (i + 0.5), seatH, 0.1);
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) cyl(parent, 0.022, 0.018, 0.07, dark, sx * (w / 2 - 0.08), 0.035, sz * (d / 2 - 0.08), 10);
}
function mesaVestida(parent, w, d, h, color, opts = {}) {
  // Mesa con funda elástica (tipo spandex): tapa + faldón ligeramente ceñido.
  const m = mat(color, { roughness: opts.rough ?? 0.42, metalness: opts.metal ?? 0 });
  softBox(parent, w, 0.035, d, 0.02, m, 0, h - 0.018, 0);
  const g = new T.BoxGeometry(w - 0.01, h - 0.04, d - 0.01, 8, 1, 2), pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i), t = y < 0 ? 0.045 : 0;      // la base de la funda se ciñe hacia las patas
    pos.setX(i, pos.getX(i) * (1 - t * (Math.abs(pos.getX(i)) > w / 2 - 0.02 ? 1 : 0.4)));
    pos.setZ(i, pos.getZ(i) * (1 - t));
  }
  g.computeVertexNormals();
  add(parent, g, m, 0, (h - 0.04) / 2, 0);
}
function mesaRedondaMantel(parent, dia, h, color) {
  const m = mat(color, { roughness: 0.55 }), r = dia / 2, seg = 64, rows = 10;
  cyl(parent, r, r, 0.03, m, 0, h - 0.015, 0, 48);
  // faldón con pliegues suaves
  const geo = new T.CylinderGeometry(r, r * 1.1, h - 0.03, seg, rows, true), pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i), y = pos.getY(i), a = Math.atan2(z, x), t = 0.5 - y / (h - 0.03);
    const k = 1 + t * (0.035 * Math.sin(a * 11) + 0.02 * Math.sin(a * 23 + 1.3));
    pos.setX(i, x * k); pos.setZ(i, z * k);
  }
  geo.computeVertexNormals(); const skirt = add(parent, geo, m, 0, (h - 0.03) / 2, 0); skirt.material.side = T.DoubleSide;
}
function bocinaTripie(parent, x = 0, z = 0) {
  const g = new T.Group(); g.position.set(x, 0, z); parent.add(g);
  const black = mat(0x18191a, { roughness: 0.55 }), grille = mat(0x2a2c2e, { roughness: 0.35, metalness: 0.4 }), steel = mat(0x303234, { roughness: 0.4, metalness: 0.6 });
  rod(g, [0, 0.45, 0], [0, 1.35, 0], 0.02, steel);
  for (let i = 0; i < 3; i++) { const a = i * Math.PI * 2 / 3; rod(g, [0, 0.62, 0], [Math.sin(a) * 0.52, 0.02, Math.cos(a) * 0.52], 0.013, steel); rod(g, [0, 0.3, 0], [Math.sin(a) * 0.26, 0.31, Math.cos(a) * 0.26], 0.008, steel); }
  const body = softBox(g, 0.42, 0.68, 0.36, 0.04, black, 0, 1.69, 0); body.name = 'Bocina';
  box(g, 0.36, 0.6, 0.012, grille, 0, 1.69, 0.182);
  cyl(g, 0.13, 0.13, 0.012, black, 0, 1.58, 0.19, 28).rotation.x = Math.PI / 2;
  return g;
}

/* ───────────────────────── catálogo ───────────────────────── */
// w = ancho (X), d = fondo (Z), h = alto, en metros con escala 1. `color` = color por defecto si es recoloreable.
const catalog = [
  { id: 'futbolito', label: 'Futbolito', cat: 'Juegos', w: 1.45, d: 1.15, h: 0.92, glb: 'futbolito.glb', desc: 'Mesa de futbolito negra con patas cromadas.' },
  { id: 'hockey', label: 'Hockey de mesa', cat: 'Juegos', w: 2.1, d: 1.1, h: 1.45, glb: 'hockey.glb', desc: 'Mesa de hockey de aire con marcador.' },

  { id: 'photobooth-tv', label: 'Cabina de fotos (tele retro)', cat: 'Fotos', w: 2.35, d: 0.6, h: 2.05, glb: 'tv_retro.glb', desc: 'La televisión roja gigante del salón, como cabina de fotos.' },

  { id: 'dj-completo', label: 'DJ completo', cat: 'Música', w: 3.4, d: 1.7, h: 2.05, desc: 'Cabina iluminada, equipo de DJ y dos bocinas.',
    build(g, p) { cabinaDJ(g, p.color || '#5b6dff', 0, 0.55); glb(g, 'dj_equipo.glb', byId('equipo-dj'), { z: -0.3, rotY: Math.PI }); bocinaTripie(g, -1.5, -0.45); bocinaTripie(g, 1.5, -0.45); } },
  { id: 'cabina-dj', label: 'Cabina de DJ (celosía LED)', cat: 'Música', w: 3.2, d: 0.7, h: 1.3, color: '#5b6dff', desc: 'Frente plegable de celosía blanca retroiluminada. El color es el de la luz.',
    build(g, p) { cabinaDJ(g, p.color || '#5b6dff', 0, 0); } },
  { id: 'equipo-dj', label: 'Equipo de DJ', cat: 'Música', w: 1.8, d: 0.85, h: 1.2, glb: 'dj_equipo.glb', desc: 'Mesa con reproductores, mezcladora y laptop.' },
  { id: 'bocina', label: 'Bocina con tripié', cat: 'Música', w: 0.9, d: 0.9, h: 2.05, desc: 'Bocina activa sobre tripié.', build(g) { bocinaTripie(g); } },

  { id: 'mesa-dulces', label: 'Mesa de dulces', cat: 'Dulces y pastel', w: 2.7, d: 1.5, h: 1.75, glb: 'mesa_dulces.glb', desc: 'Mesa de dulces azul claro y dorado.' },
  { id: 'mesa-pastel', label: 'Mesa del pastel', cat: 'Dulces y pastel', w: 1.0, d: 1.0, h: 1.5, color: '#ffffff', desc: 'Mesa redonda con mantel y pastel de XV de tres pisos. El color es el del mantel.',
    build(g, p) { mesaRedondaMantel(g, 0.9, 0.76, p.color || '#ffffff'); glb(g, 'mesa_pastel.glb', { w: 0.5, d: 0.5, h: 0.72, label: 'Pastel de XV' }, { y: 0.76 }); } },

  { id: 'trono', label: 'Silla principal (trono)', cat: 'Mesa principal', w: 0.78, d: 0.8, h: 1.75, glb: 'trono.glb', desc: 'Silla alta plateada con tapiz capitonado para la festejada.' },
  { id: 'mesa-plateada', label: 'Mesa plateada', cat: 'Mesa principal', w: 2.4, d: 0.7, h: 0.76, color: '#b9bcc2', desc: 'Mesa rectangular con funda plateada.',
    build(g, p) { mesaVestida(g, 2.4, 0.7, 0.76, p.color || '#b9bcc2', { metal: 0.55, rough: 0.32 }); } },
  { id: 'letras-xv', label: 'Letras XV gigantes', cat: 'Mesa principal', w: 2.7, d: 0.4, h: 1.5, color: '#ffffff', desc: 'Letras XV de 1.5 m, como las del escenario.',
    build(g, p) { letrasXV(g, p.color || '#ffffff'); } },

  { id: 'periquera', label: 'Periquera con 4 bancos', cat: 'Lounge', w: 1.75, d: 1.75, h: 1.14, color: '#fbfaf5', desc: 'Mesa alta blanca con cuatro bancos altos.',
    build(g, p) { const c = p.color || '#fbfaf5'; mesaAlta(g, c); for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; altoBanco(g, c, Math.sin(a) * 0.62, Math.cos(a) * 0.62, a + Math.PI); } } },
  { id: 'periquera-2', label: 'Periquera con 2 bancos', cat: 'Lounge', w: 0.75, d: 1.72, h: 1.14, color: '#fbfaf5', desc: 'Mesa alta con dos bancos enfrentados; cabe en pasillos y en el mezanine.',
    build(g, p) { const c = p.color || '#fbfaf5'; mesaAlta(g, c); altoBanco(g, c, 0, 0.62, Math.PI); altoBanco(g, c, 0, -0.62, 0); } },
  { id: 'periquera-sola', label: 'Periquera sola', cat: 'Lounge', w: 0.72, d: 0.72, h: 1.1, color: '#fbfaf5', desc: 'Mesa alta de coctel.', build(g, p) { mesaAlta(g, p.color || '#fbfaf5'); } },
  { id: 'banco-alto', label: 'Banco alto', cat: 'Lounge', w: 0.46, d: 0.46, h: 1.14, color: '#fbfaf5', desc: 'Banco alto tipo Tiffany.', build(g, p) { altoBanco(g, p.color || '#fbfaf5'); } },
  { id: 'coctelera-negra', label: 'Mesa de coctel negra', cat: 'Lounge', w: 0.62, d: 0.62, h: 1.08, desc: 'Pedestal negro cuadrado, como los del salón.',
    build(g) { const m = mat(0x1b1c1d, { roughness: 0.4 }); box(g, 0.6, 0.035, 0.6, m, 0, 1.06, 0); box(g, 0.2, 1.0, 0.2, m, 0, 0.54, 0); box(g, 0.48, 0.04, 0.48, m, 0, 0.02, 0); } },
  { id: 'sala-lounge', label: 'Sofá lounge', cat: 'Lounge', w: 1.9, d: 0.85, h: 0.76, color: '#f6f4ee', desc: 'Sofá blanco de dos o tres plazas.', build(g, p) { sofa(g, 1.9, p.color || '#f6f4ee'); } },
  { id: 'sillon-lounge', label: 'Sillón lounge', cat: 'Lounge', w: 0.95, d: 0.85, h: 0.76, color: '#f6f4ee', desc: 'Sillón individual.', build(g, p) { sofa(g, 0.95, p.color || '#f6f4ee'); } },
  { id: 'puff', label: 'Puff', cat: 'Lounge', w: 0.5, d: 0.5, h: 0.42, color: '#f6f4ee', desc: 'Taburete cuadrado.', build(g, p) { softBox(g, 0.5, 0.4, 0.5, 0.05, mat(p.color || '#f6f4ee', { roughness: 0.62 }), 0, 0.2, 0); } },
  { id: 'mesa-centro', label: 'Mesa de centro', cat: 'Lounge', w: 1.0, d: 0.55, h: 0.36, color: '#2b2a2a', desc: 'Mesa baja para la sala.',
    build(g, p) { const m = mat(p.color || '#2b2a2a', { roughness: 0.35 }); softBox(g, 1.0, 0.05, 0.55, 0.02, m, 0, 0.335, 0); for (const sx of [-1, 1]) for (const sz of [-1, 1]) box(g, 0.05, 0.31, 0.05, m, sx * 0.44, 0.155, sz * 0.22); } },

  { id: 'alfombra-roja', label: 'Alfombra roja', cat: 'Decoración', w: 1.3, d: 4.5, h: 0.02, color: '#b3122e', flat: true, desc: 'Camino de alfombra.',
    build(g, p) { const m = mat(p.color || '#b3122e', { roughness: 0.95 }); const o = box(g, 1.3, 0.016, 4.5, m, 0, 0.008, 0); o.castShadow = false; } },
  { id: 'biombo-celosia', label: 'Biombo de celosía', cat: 'Decoración', w: 1.6, d: 0.2, h: 2.3, color: '#b3122e', desc: 'Panel calado con el patrón de hojas del salón.',
    build(g, p) { celosiaPanel(g, 1.6, 2.3, p.color || '#b3122e', 0xf4f1ea); } },
  { id: 'barril', label: 'Barril', cat: 'Decoración', w: 0.62, d: 0.62, h: 0.9, desc: 'Barril de madera.', build(g) { barril(g); } },
];
function byId(id) { return catalog.find(c => c.id === id); }

function cabinaDJ(g, luz, x, z) {
  // Cuatro hojas plegadas en zigzag, como la cabina del Espacio Nocturno.
  const grp = new T.Group(); grp.position.set(x, 0, z); g.add(grp);
  const pw = 0.86, h = 1.28, a = rad(16);
  let cx = -1.5 * pw * Math.cos(a);
  for (let i = 0; i < 4; i++) {
    const s = i % 2 ? -1 : 1, panel = celosiaPanel(grp, pw, h, 0xffffff, luz, { glow: 0.9 });
    panel.position.set(cx, 0, 0); panel.rotation.y = s * a; cx += pw * Math.cos(a);
  }
  const lamp = new T.PointLight(new T.Color(luz), 0.6, 4.5, 2); lamp.position.set(0, 0.7, 0.5); grp.add(lamp);
}
// Focos LED de marquesina: una sola geometría y un material emisivo compartidos por todas las letras.
let ledGeo = null, ledMat = null;
function letrasXV(g, color) {
  const m = mat(color, { roughness: 0.45, emissive: 0xffffff, emissiveIntensity: 0.16 }), H = 1.5, th = 0.3, depth = 0.3;
  // focos a lo largo de los trazos de la X y la V, sobre la cara (frente = +z), cada ~11 cm; sin luces reales
  if (!ledGeo) { ledGeo = shared(new T.SphereGeometry(0.028, 8, 6)); ledMat = shared(mat(0xffffff, { emissive: 0xffffff, emissiveIntensity: 1, roughness: 0.3 })); }
  const strokes = [[[-1.15, 0.09], [-0.3, 1.41]], [[-0.3, 0.09], [-1.15, 1.41]], [[0.3, 1.41], [0.725, 0.2]], [[1.15, 1.41], [0.725, 0.2]]], pts = [];
  for (const [a, b] of strokes) { const n = Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.11);
    for (let i = 0; i <= n; i++) { const x = a[0] + (b[0] - a[0]) * i / n, y = a[1] + (b[1] - a[1]) * i / n;
      if (!pts.some(p => Math.hypot(p[0] - x, p[1] - y) < 0.07)) pts.push([x, y]); } }   // sin repetir en el cruce de la X ni en el pico de la V
  const leds = new T.InstancedMesh(ledGeo, ledMat, pts.length), o = new T.Object3D(); leds.name = 'Focos LED';
  pts.forEach(([x, y], i) => { o.position.set(x, y, depth / 2 + 0.02); o.updateMatrix(); leds.setMatrixAt(i, o.matrix); });
  leds.castShadow = false; g.add(leds);
  const ex = { depth, bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.012, bevelSegments: 2 };
  // X: dos barras diagonales
  const bar = (x0, x1) => { const s = new T.Shape(); s.moveTo(x0, 0); s.lineTo(x0 + th, 0); s.lineTo(x1 + th, H); s.lineTo(x1, H); s.closePath(); return s; };
  const W = 1.15;
  for (const s of [bar(0, W - th), bar(W - th, 0)]) { const geo = new T.ExtrudeGeometry(s, ex); geo.translate(-1.3, 0, -depth / 2); add(g, geo, m); }
  // V
  const v = new T.Shape(); v.moveTo(0, H); v.lineTo(th, H); v.lineTo(W / 2, th * 1.25); v.lineTo(W - th, H); v.lineTo(W, H); v.lineTo(W / 2 + th * 0.55, 0); v.lineTo(W / 2 - th * 0.55, 0); v.closePath();
  const gv = new T.ExtrudeGeometry(v, ex); gv.translate(0.15, 0, -depth / 2); add(g, gv, m);
}
function barril(g) {
  const wood = mat(0x8a5a33, { roughness: 0.7 }), iron = mat(0x3a3a3c, { roughness: 0.45, metalness: 0.6 });
  const pts = []; for (let i = 0; i <= 12; i++) { const t = i / 12; pts.push(new T.Vector2(0.24 + 0.07 * Math.sin(Math.PI * t), t * 0.9)); }
  add(g, new T.LatheGeometry(pts, 28), wood); cyl(g, 0.235, 0.235, 0.02, wood, 0, 0.885, 0, 28);
  for (const t of [0.08, 0.3, 0.7, 0.92]) { const r = 0.243 + 0.07 * Math.sin(Math.PI * t); const o = add(g, new T.TorusGeometry(r, 0.012, 6, 32), iron, 0, t * 0.9, 0); o.rotation.x = Math.PI / 2; }
}

/* ───────────────────────── API ───────────────────────── */
function normalize(p) {
  if (!p || !Number.isSafeInteger(p.id) || p.id < 1) throw Error('Objeto no válido');
  const def = byId(p.type); if (!def) throw Error('Tipo de objeto desconocido: ' + p.type);
  const out = { id: p.id, type: p.type };
  for (const [k, min, max, fallback] of [['x', -5, 45, null], ['z', -5, 65, null], ['angle', -3600, 3600, 0], ['scale', 0.3, 3, 1]]) {
    const v = p[k] ?? fallback;
    if (!Number.isFinite(v) || v < min || v > max) throw Error('Medida de objeto no válida: ' + k);
    out[k] = v;
  }
  out.angle = Math.round(((out.angle % 360) + 360) % 360 * 100) / 100;
  if (p.color !== undefined && p.color !== null && p.color !== '') {
    if (typeof p.color !== 'string' || !/^#[\da-f]{6}$/i.test(p.color)) throw Error('Color de objeto no válido');
    if (def.color) out.color = p.color;
  }
  if (p.label !== undefined) { if (typeof p.label !== 'string' || p.label.length > 40) throw Error('El nombre del objeto admite hasta 40 caracteres'); if (p.label) out.label = p.label; }
  if (p.piso === 1) out.piso = 1;          // 1 = nivel alto (mezanine) cuando el salón lo tiene
  if (p.fijo === true) out.fijo = true;     // bloqueado: no se arrastra por accidente
  return out;
}
/** Grupo del objeto ya escalado, sin posicionar ni girar (eso lo hace quien lo coloca). */
function build(p) {
  const def = byId(p.type), group = new T.Group(), inner = new T.Group();
  group.name = p.label || def.label; group.userData.propId = p.id; group.userData.propType = p.type;
  inner.scale.set(p.scale || 1, p.scale || 1, -(p.scale || 1)); group.add(inner);
  if (def.build) def.build(inner, p); else glb(inner, def.glb, def);
  return group;
}
/** Huella en planta (m), ya con escala. */
function footprint(p) { const def = byId(p.type), s = p.scale || 1; return { w: def.w * s, d: def.d * s, h: def.h * s, flat: !!def.flat }; }
/** Libera sólo lo que es propio del grupo (no geometrías/materiales/texturas compartidas). */
function dispose(group) {
  group.traverse(o => {
    if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose();
    for (const m of o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : []) {
      if (m.userData.shared) continue;
      for (const k of ['map', 'alphaMap']) if (m[k] && !m[k].userData.shared) m[k].dispose();
      m.dispose();
    }
  });
}
const categories = [...new Set(catalog.map(c => c.cat))];
window.JCHProps = { catalog, categories, byId, normalize, build, footprint, dispose, onAssetLoad, preload: ids => ids.map(byId).filter(d => d && d.glb).forEach(d => loadGLB(d.glb)),
  parts: { celosiaPanel, sofa, altoBanco, mesaAlta, bocinaTripie, barril, softBox, celosiaMask } };
})();
