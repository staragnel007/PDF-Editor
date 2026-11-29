// Minimal static file server for hosting PDF Editor (e.g. on Railway).
// No dependencies: uses only Node's built-in modules.
// All PDF processing happens in the visitor's browser; this server only sends files.

const http = require('http');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const PORT = Number(process.env.PORT) || 3000; // Railway provides PORT
const ROOT = __dirname;

// Only these folders/files are served, so server.js, package.json, .git etc. stay private.
const PUBLIC = ['index.html', 'css/', 'js/', 'vendor/'];

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.wasm': 'application/wasm',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.bcmap': 'application/octet-stream',
  '.pfb': 'application/octet-stream',
  '.ttf': 'font/ttf',
  '.woff2': 'font/woff2',
  '.icc': 'application/octet-stream',
  '.md': 'text/plain; charset=utf-8',
};
const COMPRESSIBLE = new Set(['.html', '.css', '.js', '.mjs', '.json', '.svg']);

const SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'X-Frame-Options': 'SAMEORIGIN',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
};

function send(res, status, body, headers = {}) {
  res.writeHead(status, { ...SECURITY_HEADERS, 'Content-Type': 'text/plain; charset=utf-8', ...headers });
  res.end(body);
}

const server = http.createServer((req, res) => {
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Method not allowed', { Allow: 'GET, HEAD' });

  let urlPath;
  try {
    urlPath = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  } catch {
    return send(res, 400, 'Bad request');
  }

  if (urlPath === '/health') return send(res, 200, 'ok', { 'Cache-Control': 'no-store' });
  if (urlPath === '/' || urlPath === '') urlPath = '/index.html';

  const rel = path.normalize(urlPath).replace(/^([/\\])+/, '');
  const file = path.join(ROOT, rel);
  const allowed = file.startsWith(ROOT + path.sep) &&
    PUBLIC.some((p) => (p.endsWith('/') ? rel.split(path.sep).join('/').startsWith(p) : rel === p));
  if (!allowed) return send(res, 404, 'Not found');

  fs.stat(file, (err, stat) => {
    if (err || !stat.isFile()) return send(res, 404, 'Not found');

    const ext = path.extname(file).toLowerCase();
    const etag = `W/"${stat.size.toString(16)}-${stat.mtimeMs.toString(16)}"`;
    const headers = {
      ...SECURITY_HEADERS,
      'Content-Type': TYPES[ext] || 'application/octet-stream',
      ETag: etag,
      // The page and app code always revalidate so visitors get updates right away;
      // the bundled libraries rarely change and can be cached for a day.
      'Cache-Control': rel.startsWith('vendor') ? 'public, max-age=86400' : 'no-cache',
    };
    if (req.headers['if-none-match'] === etag) { res.writeHead(304, headers); return res.end(); }

    const gzip = COMPRESSIBLE.has(ext) && /\bgzip\b/.test(req.headers['accept-encoding'] || '');
    if (gzip) { headers['Content-Encoding'] = 'gzip'; headers.Vary = 'Accept-Encoding'; }
    else headers['Content-Length'] = stat.size;

    res.writeHead(200, headers);
    if (req.method === 'HEAD') return res.end();
    const stream = fs.createReadStream(file);
    stream.on('error', () => res.destroy());
    (gzip ? stream.pipe(zlib.createGzip()) : stream).pipe(res);
  });
});

server.listen(PORT, '0.0.0.0', () => console.log(`PDF Editor running on port ${PORT}`));

// Shut down cleanly when Railway stops or redeploys the service.
for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, () => server.close(() => process.exit(0)));
