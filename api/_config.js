'use strict';
// Configuración única del backend de enlaces para las funciones de Vercel.
// La llave "sb_publishable_…" es pública por diseño (la usa también el navegador); no es un secreto.
// process.env.JCH_RPC_URL permite apuntar a otro endpoint (p. ej. el mock local de scripts/dev.mjs).
const RPC_URL = 'https://vuzyhbiwnnngeohysxcw.supabase.co/rest/v1/rpc/jch3d_rpc';
const PUBLIC_KEY = 'sb_publishable_26WQI_ceor1wl2Nk43BR1A_NH1zJYDK';
// Misma lista que c_reservados del SQL, src/share.js y vercel.json (si cambia una, cambian las cuatro).
const RESERVED = ['presentacion', 'assets', 'api', 'sw', 'index', 'editor', 'favicon', 'robots', 'admin', 'login', 'static', 'public', 'media', 'img', 'js', 'css', 'sitemap'];
const SLUG_RE = /^[a-z0-9][a-z0-9-]{1,59}$/;

function endpoint() {
  const url = process.env.JCH_RPC_URL || RPC_URL;
  if (/^https?:\/\//.test(url)) return url;
  // URL relativa (mock local): se resuelve contra el origen del servidor de desarrollo.
  return new URL(url, process.env.JCH_RPC_ORIGIN || 'http://127.0.0.1:' + (process.env.PORT || 4173)).href;
}

function validSlug(slug) {
  return typeof slug === 'string' && SLUG_RE.test(slug) && !RESERVED.includes(slug);
}

async function rpc(op, args = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const response = await fetch(endpoint(), {
      method: 'POST',
      headers: { apikey: PUBLIC_KEY, Authorization: 'Bearer ' + PUBLIC_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_op: op, p_args: args }),
      signal: controller.signal
    });
    let data = null;
    try { data = await response.json(); } catch { data = null; }
    if (data && typeof data === 'object' && typeof data.ok === 'boolean') return data;
    return { ok: false, error: 'servidor', mensaje: 'Respuesta inesperada del servidor (HTTP ' + response.status + ')' };
  } catch (e) {
    return { ok: false, error: 'red', mensaje: 'No se pudo contactar al servidor de enlaces' };
  } finally {
    clearTimeout(timer);
  }
}

function requestURL(req) {
  return new URL(req.url || '/', 'http://localhost');
}

// Origen público (para og:url y og:image). Se limita a caracteres de host válidos.
function origin(req) {
  const h = req.headers || {};
  const pick = v => String(Array.isArray(v) ? v[0] : v || '').split(',')[0].trim();
  let host = pick(h['x-forwarded-host']) || pick(h.host) || 'jch3d.vercel.app';
  if (!/^[a-z0-9.-]+(:\d{1,5})?$/i.test(host)) host = 'jch3d.vercel.app';
  let proto = pick(h['x-forwarded-proto']);
  if (proto !== 'http' && proto !== 'https') proto = /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(host) ? 'http' : 'https';
  return proto + '://' + host;
}

module.exports = { RPC_URL, PUBLIC_KEY, RESERVED, SLUG_RE, endpoint, validSlug, rpc, requestURL, origin };
