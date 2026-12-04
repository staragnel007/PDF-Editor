// Founders dashboard for PDFs Lab.
// Everything that comes from visitors (feedback, error text) is inserted with
// textContent, never as HTML.

const $ = (id) => document.getElementById(id);
const SERIES = [
  { key: 'visit', name: 'Visits', color: 'var(--s1)' },
  { key: 'open', name: 'PDFs opened', color: 'var(--s2)' },
  { key: 'download', name: 'Downloads', color: 'var(--s3)' },
];
const TOOL_NAMES = {
  edittext: 'Edit text', indictype: 'Indian-language typing', check: 'Checkbox', text: 'Add text', draw: 'Draw / sign', line: 'Line', highlight: 'Highlight',
  whiteout: 'White-out', box: 'Box', image: 'Image', rotate: 'Rotate page', deletepage: 'Delete page',
};
const SVG = 'http://www.w3.org/2000/svg';

let data = null;
let rangeDays = 30;
let timer = null;

// ---------- helpers ----------
function el(tag, attrs = {}, ...kids) {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (k === 'class') e.className = v;
    else if (k === 'text') e.textContent = v;
    else e.setAttribute(k, v);
  }
  for (const k of kids) if (k != null) e.append(k);
  return e;
}
function svg(tag, attrs = {}, parent) {
  const e = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v);
  if (parent) parent.appendChild(e);
  return e;
}
const fmt = (n) => Number(n).toLocaleString('en-IN');
const sum = (rows, key) => rows.reduce((a, r) => a + (r[key] || 0), 0);
const dayLabel = (iso, opts = { day: 'numeric', month: 'short' }) =>
  new Date(iso + 'T12:00:00Z').toLocaleDateString('en-IN', { ...opts, timeZone: 'UTC' });
function ago(ms) {
  const s = Math.round((Date.now() - ms) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return `${Math.round(s / 86400)} days ago`;
}
function duration(sec) {
  const d = Math.floor(sec / 86400), h = Math.floor((sec % 86400) / 3600), m = Math.floor((sec % 3600) / 60);
  return d ? `${d}d ${h}h` : h ? `${h}h ${m}m` : `${m}m`;
}

async function api(path, opts = {}) {
  const r = await fetch(path, { credentials: 'same-origin', ...opts,
    headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) } });
  if (r.status === 401) { showLogin(); throw new Error('signed out'); }
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(body.error || `Request failed (${r.status})`);
  return body;
}

// ---------- sign in ----------
function showLogin(message = '') {
  clearInterval(timer);
  $('dash').hidden = true;
  $('login').hidden = false;
  $('loginError').textContent = message;
  $('password').value = '';
  setPasswordVisible(false);
  $('password').focus();
}
$('loginForm').addEventListener('submit', async (e) => {
  e.preventDefault();
  const btn = $('loginBtn');
  btn.disabled = true;
  btn.textContent = 'Signing in…';
  $('loginError').textContent = '';
  try {
    const r = await fetch('/api/admin/login', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ password: $('password').value }) });
    const body = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(body.error || 'Sign in failed.');
    await load();
  } catch (err) {
    $('loginError').textContent = err.message;
    $('password').select();
  } finally {
    btn.disabled = false;
    btn.textContent = 'Sign in';
  }
});
// Eye button: show or hide the password while typing.
function setPasswordVisible(show) {
  $('password').type = show ? 'text' : 'password';
  const eye = $('pwEye');
  eye.setAttribute('aria-pressed', String(show));
  eye.setAttribute('aria-label', show ? 'Hide password' : 'Show password');
  eye.title = show ? 'Hide password' : 'Show password';
}
$('pwEye').addEventListener('click', () => {
  const input = $('password');
  const pos = input.selectionStart;
  setPasswordVisible(input.type === 'password');
  input.focus();
  try { input.setSelectionRange(pos, pos); } catch { /* not all browsers allow this */ }
});

$('logout').addEventListener('click', async () => {
  await fetch('/api/admin/logout', { method: 'POST' }).catch(() => {});
  showLogin();
});

// ---------- load & render ----------
async function load() {
  data = await api('/api/admin/summary');
  $('login').hidden = true;
  $('dash').hidden = false;
  render();
  clearInterval(timer);
  timer = setInterval(() => load().catch(() => {}), 60000);
}

function render() {
  const rows = data.days.slice(-rangeDays);
  const prev = rangeDays < data.days.length ? data.days.slice(-rangeDays * 2, -rangeDays) : null;
  $('updated').textContent = `Updated ${new Date(data.now).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })} · days counted in ${data.timeZone} time · refreshes every minute`;
  renderTiles(rows, prev);
  renderChart(rows);
  renderTable(rows);
  renderTools(rows);
  renderHealth(rows);
  renderFeedback();
  renderErrors();
}

function renderTiles(rows, prev) {
  const fbSince = Date.parse(rows[0].date + 'T00:00:00Z') - 86400e3;
  const fbNow = data.feedback.filter((f) => f.at >= fbSince).length;
  const opened = sum(rows, 'open'), downloads = sum(rows, 'download');
  const rate = opened ? Math.round((downloads / opened) * 100) : null;
  const pOpened = prev && sum(prev, 'open'), pDownloads = prev && sum(prev, 'download');
  const pRate = prev && pOpened ? Math.round((pDownloads / pOpened) * 100) : null;
  const tiles = [
    { label: 'Visitors', value: sum(rows, 'uniques'), prev: prev && sum(prev, 'uniques') },
    { label: 'Visits', value: sum(rows, 'visit'), prev: prev && sum(prev, 'visit') },
    { label: 'PDFs opened', value: opened, prev: pOpened },
    { label: 'Downloads', value: downloads, prev: pDownloads },
    { label: 'Opened files downloaded', value: rate, prev: pRate, pct: true },
  ];
  const box = $('tiles');
  box.textContent = '';
  for (const t of tiles) {
    const delta = el('div', { class: 'delta' });
    if (t.value == null) delta.textContent = 'No files opened yet';
    else if (t.prev == null || (t.prev === 0 && t.value === 0)) delta.textContent = rangeDays === 90 ? `${fmt(data.allTime[{ Visitors: 'uniques', Visits: 'visit', 'PDFs opened': 'open', Downloads: 'download' }[t.label]] ?? 0)} all time` : 'No earlier data';
    else {
      const diff = t.value - t.prev;
      const cls = diff > 0 ? 'up' : diff < 0 ? 'down' : '';
      const txt = t.pct ? `${diff > 0 ? '+' : ''}${diff} pts` : t.prev === 0 ? 'new' : `${diff > 0 ? '+' : ''}${Math.round((diff / t.prev) * 100)}%`;
      delta.append(el('b', { class: cls, text: txt }), ` vs previous ${rangeDays} days`);
    }
    if (t.pct && t.value != null && delta.textContent === 'No earlier data') delta.textContent = `${fmt(downloads)} of ${fmt(opened)} files`;
    box.append(el('div', { class: 'tile' },
      el('div', { class: 'label', text: t.label }),
      el('div', { class: 'value', text: t.value == null ? '–' : t.pct ? `${t.value}%` : fmt(t.value) }),
      delta));
  }
}

// ---------- line chart ----------
function niceMax(v) {
  if (v <= 4) return 4;
  const p = 10 ** Math.floor(Math.log10(v));
  for (const m of [1, 2, 2.5, 5, 10]) if (m * p >= v) return m * p;
  return 10 * p;
}

function renderChart(rows) {
  const legend = $('legend');
  legend.textContent = '';
  for (const s of SERIES) legend.append(el('span', {}, Object.assign(el('i'), { style: `background:${s.color}` }), s.name));

  const box = $('chart');
  box.textContent = '';
  const W = Math.max(box.clientWidth, 320), H = 280;
  const m = { l: 40, r: 96, t: 12, b: 28 };
  const iw = W - m.l - m.r, ih = H - m.t - m.b;
  const root = svg('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `Daily visits, PDFs opened and downloads for the last ${rangeDays} days` }, box);
  root.style.height = H + 'px';

  const max = niceMax(Math.max(1, ...rows.flatMap((r) => SERIES.map((s) => r[s.key]))));
  const x = (i) => m.l + (rows.length === 1 ? iw / 2 : (i * iw) / (rows.length - 1));
  const y = (v) => m.t + ih - (v / max) * ih;

  const grid = svg('g', { class: 'grid' }, root);
  const axis = svg('g', { class: 'axis' }, root);
  for (let k = 0; k <= 4; k++) {
    const v = (max * k) / 4;
    svg('line', { x1: m.l, x2: m.l + iw, y1: y(v), y2: y(v) }, grid);
    const t = svg('text', { x: m.l - 8, y: y(v) + 4, 'text-anchor': 'end' }, axis);
    t.textContent = Number.isInteger(v) ? fmt(v) : v.toFixed(1);
  }
  const step = Math.ceil(rows.length / 7);
  rows.forEach((r, i) => {
    if ((rows.length - 1 - i) % step) return;
    const t = svg('text', { x: x(i), y: H - 8, 'text-anchor': 'middle' }, axis);
    t.textContent = dayLabel(r.date);
  });

  const total = rows.reduce((a, r) => a + r.visit + r.open + r.download, 0);
  if (!total) {
    const t = svg('text', { class: 'empty', x: m.l + iw / 2, y: m.t + ih / 2, 'text-anchor': 'middle' }, root);
    t.textContent = 'No activity in this period yet';
  }

  // Lines, then end labels pushed apart so they never overlap.
  const ends = [];
  for (const s of SERIES) {
    const d = rows.map((r, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(r[s.key]).toFixed(1)}`).join('');
    svg('path', { class: 'series', d, stroke: s.color }, root);
    ends.push({ s, y: y(rows[rows.length - 1][s.key]) });
  }
  ends.sort((a, b) => a.y - b.y);
  for (let i = 1; i < ends.length; i++) ends[i].y = Math.max(ends[i].y, ends[i - 1].y + 15);
  // If the stack runs past the bottom of the plot, slide it back up as a block.
  const overflow = ends[ends.length - 1].y - (m.t + ih);
  if (overflow > 0) for (const e of ends) e.y -= overflow;
  for (const e of ends) {
    const t = svg('text', { class: 'end-label', x: m.l + iw + 8, y: e.y + 4 }, root);
    t.textContent = e.s.name;
  }

  // Hover: a crosshair snaps to the nearest day and one tooltip lists every series.
  const cross = svg('line', { class: 'cross', y1: m.t, y2: m.t + ih, visibility: 'hidden' }, root);
  const dots = SERIES.map((s) => svg('circle', { class: 'dot', r: 4, fill: s.color, visibility: 'hidden' }, root));
  const hit = svg('rect', { x: m.l - 6, y: m.t, width: iw + 12, height: ih, fill: 'transparent' }, root);
  const tip = $('tip');
  const show = (clientX) => {
    const r = root.getBoundingClientRect();
    const px = ((clientX - r.left) / r.width) * W;
    const i = Math.max(0, Math.min(rows.length - 1, Math.round(((px - m.l) / iw) * (rows.length - 1))));
    const row = rows[i];
    cross.setAttribute('x1', x(i)); cross.setAttribute('x2', x(i)); cross.setAttribute('visibility', 'visible');
    SERIES.forEach((s, k) => { dots[k].setAttribute('cx', x(i)); dots[k].setAttribute('cy', y(row[s.key])); dots[k].setAttribute('visibility', 'visible'); });
    tip.textContent = '';
    tip.append(el('div', { class: 't-date', text: dayLabel(row.date, { weekday: 'short', day: 'numeric', month: 'short' }) }));
    for (const s of SERIES) tip.append(el('div', { class: 't-row' }, el('span', {}, Object.assign(el('i'), { style: `background:${s.color}` }), s.name), el('b', { text: fmt(row[s.key]) })));
    tip.hidden = false;
    const sx = r.left + (x(i) / W) * r.width;
    const left = sx + 14 + tip.offsetWidth > window.innerWidth ? sx - 14 - tip.offsetWidth : sx + 14;
    tip.style.left = left + 'px';
    tip.style.top = r.top + 20 + 'px';
  };
  const hide = () => { tip.hidden = true; cross.setAttribute('visibility', 'hidden'); dots.forEach((d) => d.setAttribute('visibility', 'hidden')); };
  hit.addEventListener('pointermove', (e) => show(e.clientX));
  hit.addEventListener('pointerleave', hide);
}

function renderTable(rows) {
  const t = el('table');
  const head = el('tr', {}, el('th', { text: 'Day' }), el('th', { text: 'Visitors' }), ...SERIES.map((s) => el('th', { text: s.name })), el('th', { text: 'Previews' }), el('th', { text: 'Errors' }));
  t.append(el('thead', {}, head));
  const body = el('tbody');
  for (const r of [...rows].reverse()) {
    body.append(el('tr', {}, el('td', { text: dayLabel(r.date, { weekday: 'short', day: 'numeric', month: 'short' }) }),
      el('td', { text: fmt(r.uniques) }), ...SERIES.map((s) => el('td', { text: fmt(r[s.key]) })), el('td', { text: fmt(r.preview) }), el('td', { text: fmt(r.errors) })));
  }
  t.append(body);
  $('tableWrap').textContent = '';
  $('tableWrap').append(t);
}
$('tableToggle').addEventListener('click', () => {
  const open = $('tableWrap').hidden;
  $('tableWrap').hidden = !open;
  $('tableToggle').textContent = open ? 'Hide table' : 'Show as table';
  $('tableToggle').setAttribute('aria-expanded', String(open));
});

// ---------- tools ----------
function renderTools(rows) {
  const totals = {};
  for (const r of rows) for (const [k, n] of Object.entries(r.tools)) totals[k] = (totals[k] || 0) + n;
  const list = Object.entries(totals).filter(([k]) => TOOL_NAMES[k]).sort((a, b) => b[1] - a[1]);
  const box = $('tools');
  box.textContent = '';
  if (!list.length) { box.append(el('p', { class: 'muted', text: 'No tools used in this period yet.' })); return; }
  const max = list[0][1];
  for (const [k, n] of list) {
    const fill = el('div', { class: 'fill' });
    fill.style.width = `${(n / max) * 100}%`;
    box.append(el('div', { class: 'bar-row', title: `${TOOL_NAMES[k]}: ${fmt(n)}` }, el('span', { text: TOOL_NAMES[k] }), el('div', { class: 'track' }, fill), el('span', { class: 'n', text: fmt(n) })));
  }
}

// ---------- health ----------
function renderHealth(rows) {
  const h = data.health;
  const st = h.storage;
  const errs = sum(rows, 'errors');
  const dl = $('health');
  dl.textContent = '';
  const row = (k, v) => dl.append(el('dt', { text: k }), el('dd', {}, v));
  row('Status', el('span', { class: 'status good', text: 'Online' }));
  row('Running for', `${duration(h.uptimeSec)} (since the last update)`);
  row('Stats storage', st.ok
    ? el('span', {}, el('span', { class: 'status good', text: st.onVolume ? 'Saved on Railway volume' : 'Saved on server disk' }),
        el('small', { text: `${st.fileKb} KB${st.savedAt ? `, last saved ${ago(st.savedAt)}` : ''}${st.onVolume ? '' : '. Add a volume so stats survive updates.'}` }))
    : el('span', {}, el('span', { class: 'status bad', text: 'Not saving' }), el('small', { text: st.error || 'Stats will reset on the next update.' })));
  row('Browser errors', el('span', { class: errs ? 'status bad' : 'status good', text: errs ? `${fmt(errs)} in the last ${rangeDays} days` : `None in the last ${rangeDays} days` }));
  row('Memory', `${h.memoryMb} MB`);
  row('Version', h.commit ? el('span', {}, h.commit, el('small', { text: h.commitMessage })) : 'Local');
  if (h.region) row('Region', h.region);
}

// ---------- feedback ----------
function renderFeedback() {
  const ul = $('feedback');
  ul.textContent = '';
  $('fbCount').textContent = data.feedbackTotal ? `(${fmt(data.feedbackTotal)})` : '';
  if (!data.feedback.length) { ul.append(el('li', {}, el('p', { class: 'muted', text: 'No feedback yet. Visitors can send it from the site’s footer or the editor’s Feedback button.' }))); return; }
  for (const f of data.feedback) {
    const meta = el('div', { class: 'meta' }, `${new Date(f.at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })} · from the ${f.page === 'editor' ? 'editor' : 'home page'}`);
    if (f.email) meta.append(' · ', el('a', { href: 'mailto:' + encodeURIComponent(f.email).replace('%40', '@'), text: f.email }));
    const del = el('button', { class: 'del', text: 'Delete', 'aria-label': 'Delete this feedback' });
    del.addEventListener('click', async () => {
      if (!confirm('Delete this feedback message?')) return;
      await api(`/api/admin/feedback/${f.id}/delete`, { method: 'POST' }).catch((e) => alert(e.message));
      load();
    });
    ul.append(el('li', {}, el('div', { class: 'msg', text: f.message }), del, meta));
  }
}

// ---------- errors ----------
function renderErrors() {
  const box = $('errors');
  box.textContent = '';
  $('clearErrors').hidden = !data.errors.length;
  if (!data.errors.length) { box.append(el('p', { class: 'muted', text: 'No errors reported. Visitors’ browsers send a short note here if something breaks.' })); return; }
  const t = el('table');
  t.append(el('thead', {}, el('tr', {}, el('th', { text: 'Error' }), el('th', { text: 'Where' }), el('th', { text: 'Times' }), el('th', { text: 'Last seen' }))));
  const body = el('tbody');
  for (const e of data.errors) body.append(el('tr', {}, el('td', { text: e.message }), el('td', { text: e.where || '–' }), el('td', { text: fmt(e.count) }), el('td', { text: ago(e.at) })));
  t.append(body);
  box.append(t);
}
$('clearErrors').addEventListener('click', async () => {
  if (!confirm('Clear the list of errors? Daily error counts are kept.')) return;
  await api('/api/admin/errors/clear', { method: 'POST' }).catch((e) => alert(e.message));
  load();
});

// ---------- controls ----------
$('range').addEventListener('click', (e) => {
  const b = e.target.closest('[data-days]');
  if (!b || !data) return;
  rangeDays = +b.dataset.days;
  $('range').querySelectorAll('button').forEach((x) => x.setAttribute('aria-checked', String(x === b)));
  render();
});
$('refresh').addEventListener('click', () => load().catch(() => {}));
let resizeTimer;
window.addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(() => data && renderChart(data.days.slice(-rangeDays)), 150); });

// Start: try the saved session; otherwise show the sign-in form.
load().catch(() => {});
