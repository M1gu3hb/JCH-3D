'use strict';
// Arma la página del cliente (/:slug) a partir de src/viewer.html, el mismo archivo que se publica en /presentacion/.
// Vercel incluye src/viewer.html en el paquete de la función gracias a "includeFiles" (vercel.json) y al
// path.join(__dirname, …) estático, que el rastreador de archivos de Vercel también detecta.
const fs = require('node:fs');
const path = require('node:path');

const VENUES = { encanto: 'Salón Encanto', espejos: 'Salón de los Espejos' };
const DESCRIPTION = 'Recorre en 3D el montaje de tu evento · Jardines Club Hípico';
let cached;

function viewerTemplate() {
  if (cached && process.env.NODE_ENV === 'production') return cached;
  const candidates = [path.join(__dirname, '..', 'src', 'viewer.html'), path.join(process.cwd(), 'src', 'viewer.html')];
  for (const file of candidates) {
    try { cached = fs.readFileSync(file, 'utf8'); return cached; } catch { /* siguiente */ }
  }
  throw new Error('No se encontró la plantilla del visor');
}

const escapeHTML = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const safeJSON = v => JSON.stringify(v).replace(/</g, '\\u003c').replace(/>/g, '\\u003e').replace(/&/g, '\\u0026').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');

function formatDate(iso) {
  if (typeof iso !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '';
  const months = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  const [y, m, d] = iso.split('-').map(Number);
  return months[m - 1] ? d + ' de ' + months[m - 1] + ' de ' + y : '';
}

function epoch(value) {
  const t = Date.parse(value || '');
  return Number.isFinite(t) ? Math.floor(t / 1000) : 0;
}

function viewerPage({ slug, origin, record }) {
  const presentation = record.presentacion || {};
  const title = String(record.titulo || presentation.title || 'Tu evento').slice(0, 100);
  const venue = VENUES[record.venue || presentation.venue] || 'Jardines Club Hípico';
  const date = formatDate(record.fecha || presentation.date);
  const pageURL = origin + '/' + slug;
  const imageURL = origin + '/api/og?slug=' + encodeURIComponent(slug) + '&v=' + epoch(record.actualizado_en);
  const description = DESCRIPTION + (date ? ' · ' + date : '');
  const head = [
    '<meta name="robots" content="noindex, nofollow">',
    '<meta name="description" content="' + escapeHTML(description) + '">',
    '<link rel="canonical" href="' + escapeHTML(pageURL) + '">',
    '<meta property="og:type" content="website">',
    '<meta property="og:site_name" content="JCH 3D · Jardines Club Hípico">',
    '<meta property="og:locale" content="es_MX">',
    '<meta property="og:title" content="' + escapeHTML(title) + '">',
    '<meta property="og:description" content="' + escapeHTML(description) + '">',
    '<meta property="og:url" content="' + escapeHTML(pageURL) + '">',
    '<meta property="og:image" content="' + escapeHTML(imageURL) + '">',
    '<meta property="og:image:secure_url" content="' + escapeHTML(imageURL) + '">',
    '<meta property="og:image:width" content="1200">',
    '<meta property="og:image:height" content="630">',
    '<meta property="og:image:type" content="image/jpeg">',
    '<meta property="og:image:alt" content="' + escapeHTML('Montaje en 3D de ' + title + ' en ' + venue) + '">',
    '<meta name="twitter:card" content="summary_large_image">',
    '<meta name="twitter:title" content="' + escapeHTML(title) + '">',
    '<meta name="twitter:description" content="' + escapeHTML(description) + '">',
    '<meta name="twitter:image" content="' + escapeHTML(imageURL) + '">'
  ].join('');
  const data = '<script id="presentationData" type="application/json">' + safeJSON(presentation) + '</script>' +
    '<script>window.__JCH_SLUG=' + safeJSON(slug) + ';</script>';
  return viewerTemplate()
    .replace(/<title>[^<]*<\/title>/, () => '<title>' + escapeHTML(title + ' · ' + venue + ' · JCH 3D') + '</title>')
    .replace('<!--JCH:HEAD-->', () => head)
    .replace(/(<h1 id="loadTitle">)[^<]*(<\/h1>)/, (_, a, b) => a + escapeHTML(title) + b)
    .replace(/(<p id="loadSub">)[^<]*(<\/p>)/, (_, a, b) => a + escapeHTML(venue + (date ? ' · ' + date : '')) + b)
    .replace('<!--JCH:DATA-->', () => data);
}

function notFoundPage(slug, message) {
  return '<!doctype html><html lang="es"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
    '<meta name="robots" content="noindex"><meta name="referrer" content="no-referrer"><title>Enlace no encontrado · JCH 3D</title><style>' +
    'html,body{margin:0;height:100%;background:#f4f2ed;color:#26322e;font:15px/1.55 system-ui,-apple-system,"Segoe UI",sans-serif}' +
    'main{min-height:100%;display:grid;place-items:center;padding:24px;box-sizing:border-box;text-align:center}' +
    '.box{max-width:420px}.m{width:72px;height:72px;margin:0 auto 22px;border:1px solid #a69a81;border-radius:20px;display:grid;place-items:center;font:600 20px Georgia,serif;letter-spacing:.06em;color:#8a7144;background:#fffffc}' +
    'h1{font:28px Georgia,serif;margin:0 0 10px}p{color:#6d7771;margin:0 0 22px}code{background:#ebe7dc;padding:2px 6px;border-radius:6px}' +
    'a{display:inline-flex;align-items:center;min-height:44px;padding:0 20px;border-radius:12px;background:#344a3e;color:#fff;text-decoration:none}</style></head>' +
    '<body><main><div class="box"><div class="m">JCH</div><h1>No encontramos este enlace</h1><p>' +
    (message ? escapeHTML(message) : 'El enlace <code>/' + escapeHTML(slug || '') + '</code> no existe o fue retirado. Pide a Jardines Club Hípico que te comparta uno nuevo.') +
    '</p><a href="/presentacion/">Ver la propuesta de referencia</a></div></main></body></html>';
}

module.exports = { viewerPage, notFoundPage, viewerTemplate, escapeHTML, safeJSON, epoch, formatDate };
