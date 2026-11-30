'use strict';
// GET /:slug  (vercel.json lo reescribe a /api/s?slug=:slug)
// Devuelve el visor con la presentación embebida y metatags Open Graph para la vista previa de WhatsApp.
const { rpc, validSlug, requestURL, origin } = require('./_config');
const { viewerPage, notFoundPage } = require('./_page');

function slugFrom(req) {
  const url = requestURL(req);
  let slug = (req.query && typeof req.query.slug === 'string' && req.query.slug) || url.searchParams.get('slug') || '';
  if (!slug && url.pathname !== '/api/s') { try { slug = decodeURIComponent(url.pathname.replace(/^\/+|\/+$/g, '')); } catch { slug = ''; } }
  return slug.toLowerCase();
}

function send(res, status, html, cache) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.setHeader('Cache-Control', cache);
  res.setHeader('X-Robots-Tag', 'noindex');
  res.end(html);
}

module.exports = async function handler(req, res) {
  const slug = slugFrom(req);
  if (req.method && req.method !== 'GET' && req.method !== 'HEAD') {
    res.statusCode = 405; res.setHeader('Allow', 'GET, HEAD'); res.end(); return;
  }
  if (!validSlug(slug)) return send(res, 404, notFoundPage(slug), 'public, max-age=0, s-maxage=60');
  const record = await rpc('obtener', { slug });
  if (!record.ok) {
    if (record.error === 'no_encontrado' || record.error === 'slug_invalido') return send(res, 404, notFoundPage(slug), 'public, max-age=0, s-maxage=30');
    return send(res, 503, notFoundPage(slug, 'No pudimos abrir la presentación en este momento. Inténtalo de nuevo en unos minutos.'), 'no-store');
  }
  if (!record.presentacion || typeof record.presentacion !== 'object') return send(res, 404, notFoundPage(slug), 'public, max-age=0, s-maxage=30');
  let html;
  try { html = viewerPage({ slug, origin: origin(req), record }); } catch (e) {
    return send(res, 500, notFoundPage(slug, 'No pudimos preparar el visor. Inténtalo de nuevo en unos minutos.'), 'no-store');
  }
  send(res, 200, req.method === 'HEAD' ? '' : html, 'public, max-age=0, s-maxage=60, stale-while-revalidate=600');
};
