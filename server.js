// PDFs Lab server: serves the app, collects anonymous usage counts, feedback and
// browser errors, and hosts the password-protected Founders admin page.
// No dependencies: uses only Node's built-in modules.
//
// PDFs are never sent here. All PDF processing happens in the visitor's browser.
//
// Settings (environment variables):
//   PORT            port to listen on (Railway sets this)
//   ADMIN_PASSWORD  password for /admin. If unset, the admin page is disabled.
//   DATA_DIR        where stats are saved. Defaults to the Railway volume
//                   (RAILWAY_VOLUME_MOUNT_PATH) or ./data.
//   STATS_TIMEZONE  time zone used to split stats into days (default Asia/Kolkata).

const http = require('http');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const crypto = require('crypto');

const PORT = Number(process.env.PORT) || 3000;
const ROOT = __dirname;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || '';
const DATA_DIR = process.env.DATA_DIR || process.env.RAILWAY_VOLUME_MOUNT_PATH || path.join(ROOT, 'data');
const STARTED = Date.now();

// ---------------------------------------------------------------------------
// Static files
// ---------------------------------------------------------------------------

// Task pages such as /edit-pdf-text/ (built by scripts/build-pages.js).
const TASK_PAGES = require('./pages/pages.js').map((p) => p.slug);

// Only these folders/files are served, so server.js, package.json, data/, .git etc. stay private.
const PUBLIC = ['index.html', 'favicon.ico', 'robots.txt', 'sitemap.xml', 'css/', 'js/', 'vendor/', 'admin/', 'assets/',
  ...TASK_PAGES.map((slug) => slug + '/'), 'licenses/'];

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.wasm': 'application/wasm',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.bcmap': 'application/octet-stream',
  '.pfb': 'application/octet-stream',
  '.ttf': 'font/ttf',
  '.woff2': 'font/woff2',
  '.icc': 'application/octet-stream',
};
const COMPRESSIBLE = new Set(['.html', '.css', '.js', '.mjs', '.json', '.svg', '.txt', '.xml']);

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
function sendJson(res, status, data, headers = {}) {
  send(res, status, JSON.stringify(data), { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', ...headers });
}

function serveStatic(req, res, urlPath) {
  if (urlPath === '/' || urlPath === '') urlPath = '/index.html';
  if (urlPath === '/admin' || urlPath === '/admin/') urlPath = '/admin/index.html';
  const task = urlPath.replace(/^\/|\/$/g, '');
  if (TASK_PAGES.includes(task) || task === 'licenses') {
    // One address per page: /edit-pdf-text redirects to /edit-pdf-text/
    if (!urlPath.endsWith('/')) return send(res, 301, '', { Location: `/${task}/` });
    urlPath = `/${task}/index.html`;
  }

  const rel = path.normalize(urlPath).replace(/^([/\\])+/, '');
  const relUrl = rel.split(path.sep).join('/');
  const file = path.join(ROOT, rel);
  const allowed = file.startsWith(ROOT + path.sep) &&
    PUBLIC.some((p) => (p.endsWith('/') ? relUrl.startsWith(p) : relUrl === p));
  if (!allowed) return send(res, 404, 'Not found');

  fs.stat(file, (err, stat) => {
    if (err || !stat.isFile()) return send(res, 404, 'Not found');

    const ext = path.extname(file).toLowerCase();
    const etag = `W/"${stat.size.toString(16)}-${stat.mtimeMs.toString(16)}"`;
    const isAdmin = relUrl.startsWith('admin/');
    const headers = {
      ...SECURITY_HEADERS,
      'Content-Type': TYPES[ext] || 'application/octet-stream',
      ETag: etag,
      // The page and app code always revalidate so visitors get updates right away;
      // the bundled libraries rarely change and can be cached for a day.
      'Cache-Control': relUrl.startsWith('vendor') || relUrl.startsWith('assets') ? 'public, max-age=86400' : 'no-cache',
    };
    if (isAdmin) { headers['X-Robots-Tag'] = 'noindex, nofollow'; headers['Cache-Control'] = 'no-store'; }
    if (!isAdmin && req.headers['if-none-match'] === etag) { res.writeHead(304, headers); return res.end(); }

    const gzip = COMPRESSIBLE.has(ext) && /\bgzip\b/.test(req.headers['accept-encoding'] || '');
    if (gzip) { headers['Content-Encoding'] = 'gzip'; headers.Vary = 'Accept-Encoding'; }
    else headers['Content-Length'] = stat.size;

    res.writeHead(200, headers);
    if (req.method === 'HEAD') return res.end();
    const stream = fs.createReadStream(file);
    stream.on('error', () => res.destroy());
    (gzip ? stream.pipe(zlib.createGzip()) : stream).pipe(res);
  });
}

// ---------------------------------------------------------------------------
// Stored data: daily counts, recent browser errors, feedback
// ---------------------------------------------------------------------------

const EVENT_TYPES = new Set(['visit', 'open', 'preview', 'download', 'notpdf']);
const TOOLS = new Set(['edittext', 'text', 'draw', 'line', 'highlight', 'whiteout', 'box', 'image', 'rotate', 'deletepage', 'indictype', 'check']);
const MAX_ERRORS = 200;
const MAX_FEEDBACK = 1000;
const DAYS_KEPT = 400;

const store = {
  days: {},      // 'YYYY-MM-DD' -> { visit, open, preview, download, uniques, errors, tools: { name: n } }
  errors: [],    // newest first: { at, message, where, count }
  feedback: [],  // newest first: { id, at, message, email, page }
};
const storage = { ok: false, file: path.join(DATA_DIR, 'stats.json'), error: '', savedAt: 0 };

const STATS_TZ = process.env.STATS_TIMEZONE || 'Asia/Kolkata';
const dateFmt = new Intl.DateTimeFormat('en-CA', { timeZone: STATS_TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
const dateOf = (ms) => dateFmt.format(new Date(ms)); // 'YYYY-MM-DD' in the stats time zone
const today = () => dateOf(Date.now());
function day(d = today()) {
  return (store.days[d] ||= { visit: 0, open: 0, preview: 0, download: 0, uniques: 0, errors: 0, tools: {} });
}

function loadStore() {
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    if (fs.existsSync(storage.file)) {
      const data = JSON.parse(fs.readFileSync(storage.file, 'utf8'));
      store.days = data.days || {};
      store.errors = data.errors || [];
      store.feedback = data.feedback || [];
    }
    fs.accessSync(DATA_DIR, fs.constants.W_OK);
    storage.ok = true;
  } catch (err) {
    storage.ok = false;
    storage.error = err.message;
    console.error('Stats storage unavailable, keeping stats in memory only:', err.message);
  }
}

let dirty = false;
function markDirty() { dirty = true; }
function saveStore() {
  if (!dirty) return;
  dirty = false;
  // Drop old days so the file stays small.
  const keys = Object.keys(store.days).sort();
  for (const k of keys.slice(0, Math.max(0, keys.length - DAYS_KEPT))) delete store.days[k];
  const tmp = storage.file + '.tmp';
  try {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(tmp, JSON.stringify(store));
    fs.renameSync(tmp, storage.file); // atomic replace, so a crash never leaves half a file
    storage.ok = true;
    storage.error = '';
    storage.savedAt = Date.now();
  } catch (err) {
    storage.ok = false;
    storage.error = err.message;
    dirty = true;
  }
}
loadStore();
setInterval(saveStore, 5000).unref();

// Unique visitors per day, counted without storing IP addresses: a hash of
// IP + browser + a random salt that changes every day and is never saved.
let uniqueDay = '', uniqueSalt = '', uniqueSeen = new Set();
function countUnique(req) {
  const d = today();
  if (d !== uniqueDay) { uniqueDay = d; uniqueSalt = crypto.randomBytes(16).toString('hex'); uniqueSeen = new Set(); }
  const h = crypto.createHash('sha256').update(uniqueSalt + clientIp(req) + (req.headers['user-agent'] || '')).digest('base64');
  if (uniqueSeen.has(h)) return;
  uniqueSeen.add(h);
  day(d).uniques++;
}

// ---------------------------------------------------------------------------
// Helpers: request body, client IP, rate limits
// ---------------------------------------------------------------------------

function readJson(req, limit = 4096) {
  return new Promise((resolve) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) { req.destroy(); resolve(null); } else chunks.push(c);
    });
    req.on('end', () => { try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}')); } catch { resolve(null); } });
    req.on('error', () => resolve(null));
  });
}

function clientIp(req) {
  // Railway (and Cloudflare in front of it) pass the visitor's address in these headers.
  return String(req.headers['cf-connecting-ip'] || req.headers['x-real-ip'] ||
    (req.headers['x-forwarded-for'] || '').split(',')[0] || req.socket.remoteAddress || '').trim();
}

// Simple fixed-window rate limiter kept in memory.
const buckets = new Map();
function limited(key, max, windowMs) {
  const now = Date.now();
  let b = buckets.get(key);
  if (!b || now > b.reset) { b = { n: 0, reset: now + windowMs }; buckets.set(key, b); }
  b.n++;
  return b.n > max;
}
setInterval(() => { const now = Date.now(); for (const [k, b] of buckets) if (now > b.reset) buckets.delete(k); }, 60000).unref();

const clean = (s, max) => String(s ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').slice(0, max).trim();

// ---------------------------------------------------------------------------
// Admin sessions: a signed, HttpOnly cookie that lasts 12 hours
// ---------------------------------------------------------------------------

const SESSION_HOURS = 12;
const SESSION_SECRET = crypto.randomBytes(32); // new on every start, so restarting signs everyone out
const COOKIE = 'pdfslab_admin';

function makeSession() {
  const exp = Date.now() + SESSION_HOURS * 3600e3;
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(String(exp)).digest('base64url');
  return `${exp}.${sig}`;
}
function validSession(req) {
  const m = (req.headers.cookie || '').match(new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`));
  if (!m) return false;
  const [exp, sig] = m[1].split('.');
  if (!exp || !sig || Date.now() > Number(exp)) return false;
  const want = crypto.createHmac('sha256', SESSION_SECRET).update(exp).digest('base64url');
  return safeEqual(sig, want);
}
function safeEqual(a, b) {
  const x = crypto.createHash('sha256').update(String(a)).digest();
  const y = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(x, y);
}
function cookieHeader(req, value, maxAge) {
  const secure = (req.headers['x-forwarded-proto'] || '').includes('https') ? '; Secure' : '';
  return `${COOKIE}=${value}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${maxAge}${secure}`;
}

// ---------------------------------------------------------------------------
// API
// ---------------------------------------------------------------------------

async function handleApi(req, res, urlPath) {
  const ip = clientIp(req);
  const post = req.method === 'POST';

  // Anonymous usage counts sent by the site.
  if (urlPath === '/api/event' && post) {
    if (limited('ev:' + ip, 120, 60e3)) return send(res, 204, '');
    const body = await readJson(req, 512);
    if (!body) return send(res, 400, 'Bad request');
    const d = day();
    if (EVENT_TYPES.has(body.type)) {
      d[body.type] = (d[body.type] || 0) + 1;
      if (body.type === 'visit') countUnique(req);
    } else if (body.type === 'tool' && TOOLS.has(body.tool)) {
      d.tools[body.tool] = (d.tools[body.tool] || 0) + 1;
    } else {
      return send(res, 400, 'Unknown event');
    }
    markDirty();
    return send(res, 204, '');
  }

  // Errors that happened in a visitor's browser (message and location only).
  if (urlPath === '/api/error' && post) {
    if (limited('er:' + ip, 20, 60e3)) return send(res, 204, '');
    const body = await readJson(req, 2048);
    if (!body) return send(res, 400, 'Bad request');
    const message = clean(body.message, 300);
    const where = clean(body.where, 200);
    if (!message) return send(res, 400, 'Missing message');
    day().errors++;
    const same = store.errors.find((e) => e.message === message && e.where === where);
    if (same) { same.count++; same.at = Date.now(); store.errors.sort((a, b) => b.at - a.at); }
    else { store.errors.unshift({ at: Date.now(), message, where, count: 1 }); store.errors.length = Math.min(store.errors.length, MAX_ERRORS); }
    markDirty();
    return send(res, 204, '');
  }

  // Feedback from the "Send feedback" box.
  if (urlPath === '/api/feedback' && post) {
    if (limited('fb:' + ip, 5, 3600e3)) return sendJson(res, 429, { error: 'Too many messages. Please try again in an hour.' });
    const body = await readJson(req, 6000);
    if (!body) return sendJson(res, 400, { error: 'Bad request' });
    const message = clean(body.message, 2000);
    const email = clean(body.email, 200);
    if (message.length < 2) return sendJson(res, 400, { error: 'Please write a message.' });
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return sendJson(res, 400, { error: 'That email address doesn’t look right.' });
    store.feedback.unshift({ id: crypto.randomBytes(6).toString('hex'), at: Date.now(), message, email, page: clean(body.page, 40) });
    store.feedback.length = Math.min(store.feedback.length, MAX_FEEDBACK);
    markDirty();
    return sendJson(res, 201, { ok: true });
  }

  // ----- Admin -----
  if (urlPath === '/api/admin/login' && post) {
    if (!ADMIN_PASSWORD) return sendJson(res, 503, { error: 'The admin page is turned off. Set ADMIN_PASSWORD on Railway to turn it on.' });
    if (limited('login:' + ip, 5, 15 * 60e3)) return sendJson(res, 429, { error: 'Too many attempts. Try again in 15 minutes.' });
    const body = await readJson(req, 1024);
    if (!body || !safeEqual(String(body.password || ''), ADMIN_PASSWORD)) {
      await new Promise((r) => setTimeout(r, 600)); // slow down guessing
      return sendJson(res, 401, { error: 'Wrong password.' });
    }
    buckets.delete('login:' + ip);
    return sendJson(res, 200, { ok: true }, { 'Set-Cookie': cookieHeader(req, makeSession(), SESSION_HOURS * 3600) });
  }
  if (urlPath === '/api/admin/logout' && post) {
    return sendJson(res, 200, { ok: true }, { 'Set-Cookie': cookieHeader(req, '', 0) });
  }
  if (urlPath.startsWith('/api/admin/')) {
    if (!validSession(req)) return sendJson(res, 401, { error: 'Please sign in.' });
    if (post && !sameOrigin(req)) return sendJson(res, 403, { error: 'Forbidden' });

    if (urlPath === '/api/admin/summary' && req.method === 'GET') return sendJson(res, 200, summary());

    const m = urlPath.match(/^\/api\/admin\/feedback\/([a-f0-9]{12})\/delete$/);
    if (m && post) {
      const before = store.feedback.length;
      store.feedback = store.feedback.filter((f) => f.id !== m[1]);
      if (store.feedback.length !== before) markDirty();
      return sendJson(res, 200, { ok: true });
    }
    if (urlPath === '/api/admin/errors/clear' && post) {
      store.errors = [];
      markDirty();
      return sendJson(res, 200, { ok: true });
    }
  }
  return sendJson(res, 404, { error: 'Not found' });
}

// Admin actions must come from the admin page itself.
function sameOrigin(req) {
  const origin = req.headers.origin;
  if (!origin) return true;
  try { return new URL(origin).host === req.headers.host; } catch { return false; }
}

function summary() {
  const days = [];
  for (let i = 89; i >= 0; i--) {
    const d = dateOf(Date.now() - i * 86400e3);
    const v = store.days[d] || {};
    days.push({ date: d, visit: v.visit || 0, uniques: v.uniques || 0, open: v.open || 0, preview: v.preview || 0, download: v.download || 0, errors: v.errors || 0, tools: v.tools || {} });
  }
  const allTime = { visit: 0, open: 0, preview: 0, download: 0, uniques: 0 };
  for (const v of Object.values(store.days)) for (const k of Object.keys(allTime)) allTime[k] += v[k] || 0;
  const mem = process.memoryUsage();
  let fileSize = 0;
  try { fileSize = fs.statSync(storage.file).size; } catch { /* not saved yet */ }
  return {
    now: Date.now(),
    timeZone: STATS_TZ,
    days,
    allTime,
    errors: store.errors.slice(0, 50),
    feedback: store.feedback.slice(0, 200),
    feedbackTotal: store.feedback.length,
    health: {
      startedAt: STARTED,
      uptimeSec: Math.round(process.uptime()),
      memoryMb: Math.round(mem.rss / 1048576),
      node: process.version,
      commit: (process.env.RAILWAY_GIT_COMMIT_SHA || '').slice(0, 7),
      commitMessage: (process.env.RAILWAY_GIT_COMMIT_MESSAGE || '').split('\n')[0].slice(0, 120),
      region: process.env.RAILWAY_REPLICA_REGION || '',
      storage: { ok: storage.ok, onVolume: !!process.env.RAILWAY_VOLUME_MOUNT_PATH, error: storage.error, savedAt: storage.savedAt, fileKb: Math.round(fileSize / 1024) },
    },
  };
}

// ---------------------------------------------------------------------------
// Router
// ---------------------------------------------------------------------------

const server = http.createServer(async (req, res) => {
  let urlPath;
  try {
    urlPath = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  } catch {
    return send(res, 400, 'Bad request');
  }

  if (urlPath === '/health') return send(res, 200, 'ok', { 'Cache-Control': 'no-store' });

  // One address for the whole site: www.pdfslab.com/... -> pdfslab.com/... (permanent).
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || '').toLowerCase();
  if (host.startsWith('www.')) {
    return send(res, 301, '', { Location: `https://${host.slice(4)}${req.url}`, 'Cache-Control': 'public, max-age=3600' });
  }
  if (urlPath.startsWith('/api/')) {
    try { return await handleApi(req, res, urlPath); } catch (err) { console.error(err); return sendJson(res, 500, { error: 'Server error' }); }
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, 'Method not allowed', { Allow: 'GET, HEAD' });
  serveStatic(req, res, urlPath);
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`PDFs Lab running on port ${PORT}`);
  console.log(`Stats: ${storage.ok ? 'saving to ' + storage.file : 'memory only (' + storage.error + ')'}`);
  console.log(`Admin page: ${ADMIN_PASSWORD ? 'enabled at /admin' : 'disabled (set ADMIN_PASSWORD to enable)'}`);
});

// Save stats and shut down cleanly when Railway stops or redeploys the service.
for (const sig of ['SIGTERM', 'SIGINT']) {
  process.on(sig, () => {
    saveStore();
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 3000).unref();
  });
}
