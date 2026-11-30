import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createRequire } from 'node:module';
import './build.mjs';

// Servidor local que emula Vercel: estático de dist/, funciones api/ (/api/s, /api/og), el rewrite /:slug
// y un mock en memoria del backend de enlaces en /__mock/rpc.
// JCH_RPC_URL=/__mock/rpc npm run dev  → editor, visor y funciones usan el mock en lugar de Supabase.
const require = createRequire(import.meta.url);
const port = Number(process.env.PORT || 4173);
const root = path.resolve('dist');
const clientRPC = process.env.JCH_RPC_URL || '';
process.env.JCH_RPC_ORIGIN ||= 'http://127.0.0.1:' + port;
const api = { '/api/s': require('../api/s.js'), '/api/og': require('../api/og.js') };
const { validSlug } = require('../api/_config.js');
const types = { '.html': 'text/html;charset=utf-8', '.js': 'application/javascript;charset=utf-8', '.css': 'text/css;charset=utf-8', '.json': 'application/json', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary', '.gz': 'application/octet-stream', '.txt': 'text/plain;charset=utf-8' };

function injectConfig(html) {
  if (!clientRPC) return html;
  return html.replace('<head>', () => '<head><script>window.JCH_RPC_URL=' + JSON.stringify(clientRPC) + ';</script>');
}

// ---------- Mock RPC (mismas operaciones, orden de validaciones y códigos de error que public.jch3d_rpc del SQL) ----------
const mock = { clave: null, links: new Map(), fails: [], lastTime: 0 };
const now = () => { const t = Math.max(Date.now(), mock.lastTime + 1000); mock.lastTime = t; return new Date(t).toISOString(); };
const fail = (error, mensaje) => ({ ok: false, error, mensaje });
const MESSAGES = { clave_requerida: 'Escribe tu clave de administrador.', clave_incorrecta: 'La clave no es correcta.', slug_invalido: 'Usa de 2 a 60 letras minúsculas, números o guiones (sin espacios ni acentos).', slug_ocupado: 'Ya existe un enlace con ese nombre.', no_encontrado: 'Este enlace no existe o fue eliminado.', muy_grande: 'El montaje o la imagen superan el tamaño permitido.', clave_debil: 'La clave debe tener entre 6 y 72 caracteres.', presentacion_invalida: 'El montaje no tiene un formato válido.', op_invalida: 'Operación no válida.' };
const err = code => fail(code, MESSAGES[code]);
const str = v => (typeof v === 'string' ? v : '');
// El SQL normaliza el nombre con lower(btrim(...)) en todas las operaciones.
const norm = v => str(v).trim().toLowerCase();
// Freno de fuerza bruta como el SQL: 8 fallos / 15 min por origen (aquí todos comparten uno) y 80 / hora en total.
function blocked() {
  const t = Date.now(); mock.fails = mock.fails.filter(f => t - f < 3600000);
  if (mock.fails.filter(f => t - f < 900000).length >= 8) return fail('bloqueado', 'Demasiados intentos con clave incorrecta. Espera 15 minutos e inténtalo de nuevo.');
  if (mock.fails.length >= 80) return fail('bloqueado', 'Demasiados intentos fallidos. Espera una hora e inténtalo de nuevo.');
  return null;
}
function rpcMock(op, a = {}) {
  if (!a || typeof a !== 'object' || Array.isArray(a)) a = {};
  const slug = norm(a.slug), clave = str(a.clave);
  if (op === 'estado') return { ok: true, clave_configurada: !!mock.clave };
  if (op === 'obtener') {
    const r = mock.links.get(slug); if (!r) return err('no_encontrado'); r.vistas++;
    return { ok: true, slug: r.slug, titulo: r.titulo, fecha: r.fecha, venue: r.venue, presentacion: r.presentacion, tiene_imagen: !!r.imagen, actualizado_en: r.actualizado_en };
  }
  if (op === 'imagen') {
    const r = mock.links.get(slug); if (!r || !r.imagen) return err('no_encontrado');
    return { ok: true, imagen: r.imagen, actualizado_en: r.actualizado_en };
  }
  if (!['guardar', 'listar', 'borrar', 'cambiar_clave'].includes(op)) return err('op_invalida');
  if (op === 'guardar') { // como el SQL: el contenido se valida antes de tocar la clave
    const img = a.imagen ? String(a.imagen) : null;
    if (!/^[a-z0-9][a-z0-9-]{1,59}$/.test(slug) || !validSlug(slug)) return err('slug_invalido');
    const p = a.presentacion;
    if (!p || typeof p !== 'object' || Array.isArray(p) || String(p.version) !== '1' || !['encanto', 'espejos'].includes(p.venue) || !p.layout || typeof p.layout !== 'object' || Array.isArray(p.layout)) return err('presentacion_invalida');
    if (JSON.stringify(p).length > 600000 || (img && img.length > 410000)) return err('muy_grande');
    if (img && !/^\/9j\/[A-Za-z0-9+/]*={0,2}$/.test(img)) return fail('imagen_invalida', 'La imagen de vista previa debe ser un JPEG válido.');
  }
  // Administrador: primero el freno, luego la clave (igual que el SQL).
  const b = blocked(); if (b) return b;
  if (!clave) return err('clave_requerida');
  if (!mock.clave) {
    if (op !== 'guardar') return fail('clave_requerida', 'Todavía no hay clave. Créala al compartir tu primer enlace.');
    if (clave.length < 6 || clave.length > 72) return err('clave_debil');
    mock.clave = clave; // como el SQL: la primera clave queda fijada aunque el resto del guardado falle
  }
  if (clave.length > 72 || clave !== mock.clave) { mock.fails.push(Date.now()); return err('clave_incorrecta'); }
  if (op === 'guardar') {
    const p = a.presentacion, img = a.imagen ? String(a.imagen) : null;
    const prev = mock.links.get(slug);
    if (prev && a.sobrescribir !== true) return err('slug_ocupado');
    const actualizado_en = now();
    mock.links.set(slug, { slug, titulo: str(a.titulo !== undefined && a.titulo !== null ? a.titulo : p.title).slice(0, 120), fecha: /^\d{4}-\d{2}-\d{2}$/.test(str(a.fecha)) ? a.fecha : '', venue: p.venue, presentacion: p, imagen: img || (prev && prev.imagen) || null, actualizado_en, vistas: prev ? prev.vistas : 0 });
    return { ok: true, slug, creado: !prev, actualizado_en };
  }
  if (op === 'listar') return { ok: true, enlaces: [...mock.links.values()].sort((x, y) => y.actualizado_en.localeCompare(x.actualizado_en)).map(({ slug, titulo, fecha, venue, actualizado_en, vistas, imagen }) => ({ slug, titulo, fecha, venue, actualizado_en, vistas, tiene_imagen: !!imagen })) };
  if (op === 'borrar') return mock.links.delete(slug) ? { ok: true } : err('no_encontrado');
  const nueva = str(a.nueva);
  if (nueva.length < 6 || nueva.length > 72) return fail('clave_debil', 'La clave nueva debe tener entre 6 y 72 caracteres.');
  mock.clave = nueva; return { ok: true };
}
async function readBody(req, limit = 2_000_000) {
  const chunks = []; let size = 0;
  for await (const c of req) { size += c.length; if (size > limit) throw Object.assign(Error('too big'), { status: 413 }); chunks.push(c); }
  return Buffer.concat(chunks).toString('utf8');
}

// ---------- Adaptador mínimo de funciones Vercel (req/res de Node) ----------
async function runFunction(handler, req, res, query) {
  const out = { statusCode: 200, headers: {}, body: null };
  const fake = {
    get statusCode() { return out.statusCode; }, set statusCode(v) { out.statusCode = v; },
    setHeader(k, v) { out.headers[k.toLowerCase()] = v; }, getHeader(k) { return out.headers[k.toLowerCase()]; },
    end(body) { out.body = body; }
  };
  req.query = query;
  await handler(req, fake);
  let body = out.body;
  if (typeof body === 'string' && /text\/html/.test(out.headers['content-type'] || '')) body = injectConfig(body);
  if (body != null && out.headers['content-length'] && typeof body === 'string') delete out.headers['content-length'];
  res.writeHead(out.statusCode, out.headers);
  res.end(body ?? undefined);
}

http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, 'http://localhost');
    let pathname; try { pathname = decodeURIComponent(url.pathname); } catch { res.writeHead(400); res.end(); return; }
    if (pathname === '/__mock/rpc') {
      if (req.method !== 'POST') { res.writeHead(405); res.end(); return; }
      let body; try { body = JSON.parse(await readBody(req)); } catch (e) { res.writeHead(e.status || 400, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ code: 'PGRST', message: 'JSON inválido' })); return; }
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      res.end(JSON.stringify(rpcMock(body.p_op, body.p_args || {}))); return;
    }
    if (api[pathname]) return await runFunction(api[pathname], req, res, Object.fromEntries(url.searchParams));
    let file = path.resolve(root, '.' + pathname);
    if (!file.startsWith(root + path.sep) && file !== root) { res.writeHead(403); res.end(); return; }
    let stat = null;
    try { stat = await fs.stat(file); if (stat.isDirectory()) { file = path.join(file, 'index.html'); stat = await fs.stat(file); } } catch { stat = null; }
    if (!stat) {
      // Igual que vercel.json: los archivos estáticos tienen prioridad; después, /:slug → /api/s?slug=:slug
      const slug = pathname.slice(1);
      if (/^[a-z0-9][a-z0-9-]{1,59}$/.test(slug) && validSlug(slug)) return await runFunction(api['/api/s'], req, res, { slug });
      res.writeHead(404, { 'Content-Type': 'text/plain;charset=utf-8' }); res.end('Archivo no encontrado'); return;
    }
    let bytes = await fs.readFile(file);
    const ext = path.extname(file);
    if (ext === '.html') bytes = injectConfig(bytes.toString('utf8'));
    res.writeHead(200, { 'Content-Type': types[ext] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
    res.end(bytes);
  } catch (e) {
    console.error(e);
    if (!res.headersSent) res.writeHead(500);
    res.end('Error interno');
  }
}).listen(port, '0.0.0.0', () => console.log('JCH 3D: http://localhost:' + port + (clientRPC ? ' · RPC: ' + clientRPC : '')));
