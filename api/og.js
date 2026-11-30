'use strict';
// GET /api/og?slug=<slug>&v=<epoch>  → imagen JPEG 1200×630 del montaje (vista previa de WhatsApp).
// La URL lleva v= (fecha de actualización), por eso puede cachearse como inmutable.
const { rpc, validSlug, requestURL } = require('./_config');

const DEFAULT_IMAGE = '/assets/og-default.jpg';

function fallback(res) {
  res.statusCode = 302;
  res.setHeader('Location', DEFAULT_IMAGE);
  res.setHeader('Cache-Control', 'public, max-age=300, s-maxage=300');
  res.end();
}

module.exports = async function handler(req, res) {
  const url = requestURL(req);
  const slug = String((req.query && req.query.slug) || url.searchParams.get('slug') || '').toLowerCase();
  const versioned = /^\d+$/.test(url.searchParams.get('v') || (req.query && req.query.v) || '');
  if (!validSlug(slug)) return fallback(res);
  const result = await rpc('imagen', { slug });
  if (!result.ok || typeof result.imagen !== 'string' || !result.imagen) return fallback(res);
  const bytes = Buffer.from(result.imagen.replace(/^data:[^,]*,/, ''), 'base64');
  // JPEG empieza con FF D8 FF; cualquier otra cosa (o algo mayor de ~300 KB, que WhatsApp descarta) se trata como “sin imagen”.
  if (bytes.length < 4 || bytes.length > 320 * 1024 || bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) return fallback(res);
  res.statusCode = 200;
  res.setHeader('Content-Type', 'image/jpeg');
  res.setHeader('Content-Length', String(bytes.length));
  res.setHeader('Cache-Control', versioned ? 'public, max-age=31536000, immutable' : 'public, max-age=0, s-maxage=300');
  res.end(req.method === 'HEAD' ? undefined : bytes);
};
