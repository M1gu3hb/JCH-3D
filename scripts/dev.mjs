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

// ---------- Mock RPC (mismas operaciones y códigos de error que el backend real) ----------
const mock = { clave: null, links: new Map(), fails: 0, lockedUntil: 0, lastTime: 0 };
const now = () => { const t = Math.max(Date.now(), mock.lastTime + 1000); mock.lastTime = t; return new Date(t).toISOString(); };
const fail = (error, mensaje) => ({ ok: false, error, mensaje });
const MESSAGES = { clave_requerida: 'Escribe la clave de administrador.', clave_incorrecta: 'La clave no es correcta.', slug_invalido: 'El nombre del enlace no es válido.', slug_ocupado: 'Ya existe un enlace con ese nombre.', no_encontrado: 'No encontramos ese enlace.', muy_grande: 'El montaje o la imagen son demasiado grandes.', clave_debil: 'La clave debe tener al menos 6 caracteres.' };
const err = code => fail(code, MESSAGES[code]);
function auth(clave) {
  if (!clave) return err('clave_requerida');
  if (Date.now() < mock.lockedUntil) return fail('bloqueado', 'Demasiados intentos. Espera ' + Math.ceil((mock.lockedUntil - Date.now()) / 60000) + ' minuto(s) e inténtalo de nuevo.');
  if (clave !== mock.clave) { if (++mock.fails >= 5) { mock.lockedUntil = Date.now() + 5 * 60000; mock.fails = 0; } return err('clave_incorrecta'); }
  mock.fails = 0; return null;
}
function rpcMock(op, a = {}) {
  const slugOK = s => validSlug(s);
  switch (op) {
    case 'estado': return { ok: true, clave_configurada: !!mock.clave };
    case 'guardar': {
      if (!slugOK(a.slug)) return err('slug_invalido');
      if (!mock.clave) { if (!a.clave) return err('clave_requerida'); if (String(a.clave).length < 6) return err('clave_debil'); mock.clave = String(a.clave); }
      else { const e = auth(a.clave); if (e) return e; }
      if (!a.presentacion || typeof a.presentacion !== 'object') return fail('muy_grande', 'Falta la presentación.');
      if (JSON.stringify(a.presentacion).length > 400000) return err('muy_grande');
      if (a.imagen && String(a.imagen).length > Math.ceil(400 * 1024 * 4 / 3)) return fail('muy_grande', 'La imagen supera 400 KB.');
      const prev = mock.links.get(a.slug);
      if (prev && !a.sobrescribir) return err('slug_ocupado');
      const actualizado_en = now();
      mock.links.set(a.slug, { slug: a.slug, titulo: String(a.titulo || '').slice(0, 100), fecha: a.fecha || '', venue: a.venue || '', presentacion: a.presentacion, imagen: a.imagen || null, actualizado_en, vistas: prev ? prev.vistas : 0 });
      return { ok: true, slug: a.slug, creado: !prev, actualizado_en };
    }
    case 'obtener': {
      const r = mock.links.get(a.slug); if (!r) return err('no_encontrado'); r.vistas++;
      return { ok: true, slug: r.slug, titulo: r.titulo, fecha: r.fecha, venue: r.venue, presentacion: r.presentacion, tiene_imagen: !!r.imagen, actualizado_en: r.actualizado_en };
    }
    case 'imagen': {
      const r = mock.links.get(a.slug); if (!r || !r.imagen) return err('no_encontrado');
      return { ok: true, imagen: r.imagen, actualizado_en: r.actualizado_en };
    }
    case 'listar': {
      const e = auth(a.clave); if (e) return e;
      return { ok: true, enlaces: [...mock.links.values()].sort((x, y) => y.actualizado_en.localeCompare(x.actualizado_en)).map(({ slug, titulo, fecha, venue, actualizado_en, vistas }) => ({ slug, titulo, fecha, venue, actualizado_en, vistas })) };
    }
    case 'borrar': {
      const e = auth(a.clave); if (e) return e;
      if (!mock.links.delete(a.slug)) return err('no_encontrado');
      return { ok: true };
    }
    case 'cambiar_clave': {
      const e = auth(a.clave); if (e) return e;
      if (typeof a.nueva !== 'string' || a.nueva.length < 6) return err('clave_debil');
      mock.clave = a.nueva; return { ok: true };
    }
    default: return fail('operacion_invalida', 'Operación no válida.');
  }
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
    const pathname = decodeURIComponent(url.pathname);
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
