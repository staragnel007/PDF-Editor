// PDF Editor — everything runs in the browser.
// pdf.js renders the pages; pdf-lib writes the edits into the downloaded PDF.
//
// All edit objects are stored in PDF user-space coordinates (points, origin at
// the bottom-left of the unrotated page). The on-screen overlay converts them
// through the current pdf.js viewport, so zooming and rotating pages keeps every
// edit in the right place, and export needs no conversion at all.

import * as pdfjsLib from '../vendor/pdfjs/pdf.min.mjs';

const VENDOR = new URL('../vendor/pdfjs/', import.meta.url).href;
pdfjsLib.GlobalWorkerOptions.workerSrc = VENDOR + 'pdf.worker.min.mjs';

const { PDFDocument, StandardFonts, rgb, degrees, BlendMode, LineCapStyle,
        pushGraphicsState, popGraphicsState } = window.PDFLib;

const SVG_NS = 'http://www.w3.org/2000/svg';
const ZOOMS = [0.5, 0.75, 1, 1.25, 1.5, 2, 2.5, 3];
const FONT_CSS = {
  Helvetica:      { family: 'Helvetica, Arial, sans-serif', weight: 400 },
  HelveticaBold:  { family: 'Helvetica, Arial, sans-serif', weight: 700 },
  TimesRoman:     { family: '"Times New Roman", Times, serif', weight: 400 },
  TimesRomanBold: { family: '"Times New Roman", Times, serif', weight: 700 },
  Courier:        { family: '"Courier New", Courier, monospace', weight: 400 },
};
const HIGHLIGHT_COLOR = '#ffe234';
const LINE_HEIGHT = 1.2;
const ASCENT = 0.9; // baseline offset from the top of a text line, as a fraction of font size

// ---------- DOM ----------
const $ = (id) => document.getElementById(id);
const els = {
  landing: $('landing'), dropzone: $('dropzone'), viewer: $('viewer'),
  toolbar: $('toolbar'), actions: $('actions'),
  fileInput: $('fileInput'), imageInput: $('imageInput'),
  color: $('color'), font: $('font'), fontSize: $('fontSize'), strokeWidth: $('strokeWidth'),
  undo: $('undoBtn'), redo: $('redoBtn'), del: $('deleteBtn'),
  zoomIn: $('zoomIn'), zoomOut: $('zoomOut'), zoomLabel: $('zoomLabel'),
  open: $('openBtn'), download: $('downloadBtn'), imageBtn: $('imageBtn'),
  toast: $('toast'), loading: $('loading'), loadingText: $('loadingText'),
};

// ---------- State ----------
const state = {
  fileName: 'document.pdf',
  bytes: null,          // original file bytes
  pdf: null,            // pdf.js document
  pages: [],            // per-page editor state
  images: new Map(),    // imgId -> { bytes, mime, url, w, h }
  tool: 'select',
  zoom: 1.25,
  selected: null,       // { page, id }
  pendingImage: null,   // imgId waiting to be placed
  undo: [],
  redo: [],
  nextId: 1,
};

let observer = null;
let textEditor = null;  // active <textarea> for typing

// ---------- Helpers ----------
const uid = () => 'o' + state.nextId++;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const mod360 = (a) => ((a % 360) + 360) % 360;

function hexToRgb(hex) {
  const n = parseInt(hex.slice(1), 16);
  return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
}

function svgEl(tag, attrs = {}, parent) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  if (parent) parent.appendChild(el);
  return el;
}

let toastTimer;
function toast(msg, isError = false) {
  els.toast.textContent = msg;
  els.toast.classList.toggle('error', isError);
  els.toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => els.toast.classList.remove('show'), isError ? 5000 : 2600);
}

function setLoading(on, text = 'Loading…') {
  els.loading.hidden = !on;
  els.loadingText.textContent = text;
}

const viewRotation = (p) => mod360(p.baseRotate + p.extraRotate);
const toScreen = (p, x, y) => p.viewport.convertToViewportPoint(x, y);
const toPdf = (p, x, y) => p.viewport.convertToPdfPoint(x, y);

function screenRect(p, o) {
  const [ax, ay] = toScreen(p, o.x1, o.y1);
  const [bx, by] = toScreen(p, o.x2, o.y2);
  return { x: Math.min(ax, bx), y: Math.min(ay, by), w: Math.abs(bx - ax), h: Math.abs(by - ay) };
}

function pointerPos(e, svg) {
  const r = svg.getBoundingClientRect();
  return [e.clientX - r.left, e.clientY - r.top];
}

// ---------- Loading a PDF ----------
async function openFile(file) {
  if (!file) return;
  if (file.type !== 'application/pdf' && !/\.pdf$/i.test(file.name)) {
    toast('Please choose a PDF file.', true);
    return;
  }
  setLoading(true, 'Opening PDF…');
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    const pdf = await pdfjsLib.getDocument({
      data: bytes.slice(), // pdf.js takes ownership of the buffer it is given
      cMapUrl: VENDOR + 'cmaps/',
      cMapPacked: true,
      standardFontDataUrl: VENDOR + 'standard_fonts/',
      wasmUrl: VENDOR + 'wasm/',
      iccUrl: VENDOR + 'iccs/',
    }).promise;

    // Make sure pdf-lib can read it too, so problems show up now rather than at download.
    const check = await PDFDocument.load(bytes, { ignoreEncryption: true });
    if (check.isEncrypted) {
      const e = new Error('encrypted');
      e.name = 'PasswordException';
      throw e;
    }

    if (state.pdf) state.pdf.destroy();
    for (const img of state.images.values()) URL.revokeObjectURL(img.url);
    Object.assign(state, {
      fileName: file.name, bytes, pdf, pages: [], images: new Map(),
      selected: null, pendingImage: null, undo: [], redo: [],
    });

    for (let i = 0; i < pdf.numPages; i++) {
      const pdfPage = await pdf.getPage(i + 1);
      state.pages.push({
        index: i, pdfPage, baseRotate: pdfPage.rotate, extraRotate: 0,
        deleted: false, objects: [], viewport: null,
        wrap: null, box: null, canvas: null, svg: null, renderTask: null, renderedKey: null,
      });
    }

    els.landing.hidden = true;
    els.viewer.hidden = false;
    buildViewer();
    els.toolbar.hidden = false;
    els.actions.hidden = false;
    setTool('select');
    updateButtons();
    document.title = file.name + ' — PDF Editor';
  } catch (err) {
    console.error(err);
    const msg = err?.name === 'PasswordException'
      ? 'This PDF is password-protected. Remove the password and try again.'
      : 'Could not open this PDF. It may be damaged or encrypted.';
    toast(msg, true);
  } finally {
    setLoading(false);
    els.fileInput.value = '';
  }
}

// ---------- Building the viewer ----------
const ICONS = {
  rotL: '<svg viewBox="0 0 24 24"><path d="M3 4v6h6M3.5 10A9 9 0 1 1 5 17"/></svg>',
  rotR: '<svg viewBox="0 0 24 24"><path d="M21 4v6h-6M20.5 10A9 9 0 1 0 19 17"/></svg>',
  del: '<svg viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>',
};

function buildViewer() {
  els.viewer.innerHTML = '';
  observer?.disconnect();
  observer = new IntersectionObserver((entries) => {
    for (const en of entries) {
      if (en.isIntersecting) renderCanvas(state.pages[+en.target.dataset.index]);
    }
  }, { root: els.viewer.parentElement, rootMargin: '800px 0px' });

  for (const p of state.pages) {
    const wrap = document.createElement('div');
    wrap.className = 'page-wrap';

    const bar = document.createElement('div');
    bar.className = 'page-bar';
    bar.innerHTML = `<span class="label"></span><div class="btns">
      <button data-act="rotL" title="Rotate left">${ICONS.rotL}</button>
      <button data-act="rotR" title="Rotate right">${ICONS.rotR}</button>
      <button data-act="del" class="danger" title="Delete page">${ICONS.del}</button></div>`;
    bar.addEventListener('click', (e) => {
      const act = e.target.closest('button')?.dataset.act;
      if (act === 'rotL') rotatePage(p, -90);
      if (act === 'rotR') rotatePage(p, 90);
      if (act === 'del') deletePage(p);
    });

    const box = document.createElement('div');
    box.className = 'page';
    box.dataset.index = p.index;
    const canvas = document.createElement('canvas');
    const svg = svgEl('svg', { class: 'overlay' });
    box.append(canvas, svg);
    wrap.append(bar, box);
    els.viewer.appendChild(wrap);

    Object.assign(p, { wrap, box, canvas, svg, renderedKey: null });
    attachPointerHandlers(p);
    layoutPage(p);
    observer.observe(box);
  }
  updatePageLabels();
}

function updatePageLabels() {
  const visible = state.pages.filter((p) => !p.deleted);
  visible.forEach((p, i) => {
    p.wrap.querySelector('.label').textContent = `Page ${i + 1} of ${visible.length}`;
    p.wrap.querySelector('[data-act="del"]').disabled = visible.length === 1;
  });
  for (const p of state.pages) p.wrap.hidden = p.deleted;
}

function layoutPage(p) {
  p.viewport = p.pdfPage.getViewport({ scale: state.zoom, rotation: viewRotation(p) });
  const { width, height } = p.viewport;
  p.box.style.width = width + 'px';
  p.box.style.height = height + 'px';
  p.svg.setAttribute('width', width);
  p.svg.setAttribute('height', height);
  p.svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
  drawOverlay(p);
  // Re-render if the page is on screen; otherwise the observer will do it later.
  const r = p.box.getBoundingClientRect();
  if (r.bottom > -800 && r.top < window.innerHeight + 800) renderCanvas(p);
}

async function renderCanvas(p) {
  if (p.deleted) return;
  const key = `${state.zoom}|${viewRotation(p)}`;
  if (p.renderedKey === key) return;
  p.renderedKey = key;
  p.renderTask?.cancel();

  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const vp = p.viewport;
  const off = document.createElement('canvas');
  off.width = Math.floor(vp.width * dpr);
  off.height = Math.floor(vp.height * dpr);
  const task = p.pdfPage.render({
    canvas: off,
    canvasContext: off.getContext('2d'),
    viewport: vp,
    transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : null,
  });
  p.renderTask = task;
  try {
    await task.promise;
    if (p.renderedKey !== key) return;
    // Swap in the finished render to avoid a blank flash while zooming.
    const c = p.canvas;
    c.width = off.width;
    c.height = off.height;
    c.style.width = vp.width + 'px';
    c.style.height = vp.height + 'px';
    c.getContext('2d').drawImage(off, 0, 0);
  } catch (err) {
    if (err?.name !== 'RenderingCancelledException') {
      console.error(err);
      p.renderedKey = null;
    }
  }
}

// ---------- Overlay drawing ----------
function drawOverlay(p) {
  const svg = p.svg;
  svg.textContent = '';
  for (const o of p.objects) {
    const g = svgEl('g', { class: 'obj', 'data-id': o.id }, svg);
    drawObject(p, o, g);
  }
  const sel = state.selected;
  if (sel && sel.page === p) {
    const o = p.objects.find((x) => x.id === sel.id);
    if (o) drawSelection(p, o);
  }
}

function drawObject(p, o, g) {
  const z = state.zoom;
  if (o.type === 'rect') {
    const r = screenRect(p, o);
    if (o.kind === 'whiteout') {
      svgEl('rect', { x: r.x, y: r.y, width: r.w, height: r.h, fill: '#fff' }, g);
    } else if (o.kind === 'highlight') {
      svgEl('rect', { x: r.x, y: r.y, width: r.w, height: r.h, fill: HIGHLIGHT_COLOR,
        'fill-opacity': 0.45, style: 'mix-blend-mode:multiply' }, g);
    } else {
      svgEl('rect', { x: r.x, y: r.y, width: r.w, height: r.h, class: 'hit' }, g);
      svgEl('rect', { x: r.x, y: r.y, width: r.w, height: r.h, fill: 'none',
        stroke: o.color, 'stroke-width': o.width * z }, g);
    }
  } else if (o.type === 'path') {
    const pts = o.points.map(([x, y]) => toScreen(p, x, y).map((n) => n.toFixed(1)).join(',')).join(' ');
    svgEl('polyline', { points: pts, fill: 'none', stroke: 'transparent',
      'stroke-width': Math.max(o.width * z, 12), 'pointer-events': 'stroke' }, g);
    svgEl('polyline', { points: pts, fill: 'none', stroke: o.color, 'stroke-width': o.width * z,
      'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, g);
  } else if (o.type === 'text') {
    const [sx, sy] = toScreen(p, o.x, o.y);
    const angle = mod360(viewRotation(p) - o.rot);
    const inner = svgEl('g', { transform: `translate(${sx},${sy}) rotate(${angle})` }, g);
    const hit = svgEl('rect', { class: 'hit' }, inner);
    const f = FONT_CSS[o.font];
    const t = svgEl('text', { x: 0, y: 0, fill: o.color, 'font-size': o.size * z,
      'font-family': f.family, 'font-weight': f.weight, style: 'white-space:pre' }, inner);
    o.text.split('\n').forEach((line, i) => {
      const ts = svgEl('tspan', { x: 0, dy: i === 0 ? 0 : o.size * z * LINE_HEIGHT }, t);
      ts.textContent = line || ' ';
    });
    const lines = o.text.split('\n').length;
    const w = Math.max(measureText(o), 8);
    hit.setAttribute('x', -2);
    hit.setAttribute('y', -o.size * z * ASCENT - 2);
    hit.setAttribute('width', w + 4);
    hit.setAttribute('height', o.size * z * LINE_HEIGHT * lines + 4);
  } else if (o.type === 'image') {
    const r = screenRect(p, o);
    const img = state.images.get(o.imgId);
    const angle = mod360(viewRotation(p) - o.rot);
    const swap = angle % 180 !== 0;
    const w = swap ? r.h : r.w;
    const h = swap ? r.w : r.h;
    const inner = svgEl('g', { transform: `translate(${r.x + r.w / 2},${r.y + r.h / 2}) rotate(${angle})` }, g);
    svgEl('image', { href: img.url, x: -w / 2, y: -h / 2, width: w, height: h, preserveAspectRatio: 'none' }, inner);
  }
}

const measureCtx = document.createElement('canvas').getContext('2d');
function measureText(o) {
  const f = FONT_CSS[o.font];
  measureCtx.font = `${f.weight} ${o.size * state.zoom}px ${f.family}`;
  return Math.max(...o.text.split('\n').map((l) => measureCtx.measureText(l).width));
}

// Bounding box of an object on screen, used for the selection outline.
function objectScreenBox(p, o) {
  if (o.type === 'rect' || o.type === 'image') return screenRect(p, o);
  if (o.type === 'path') {
    const pts = o.points.map(([x, y]) => toScreen(p, x, y));
    const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]);
    const pad = (o.width * state.zoom) / 2;
    return { x: Math.min(...xs) - pad, y: Math.min(...ys) - pad,
      w: Math.max(...xs) - Math.min(...xs) + pad * 2, h: Math.max(...ys) - Math.min(...ys) + pad * 2 };
  }
  // text: rotate the corners of its local box into screen space
  const z = state.zoom;
  const [sx, sy] = toScreen(p, o.x, o.y);
  const a = (mod360(viewRotation(p) - o.rot) * Math.PI) / 180;
  const w = Math.max(measureText(o), 8);
  const h = o.size * z * LINE_HEIGHT * o.text.split('\n').length;
  const top = -o.size * z * ASCENT;
  const pts = [[0, top], [w, top], [0, top + h], [w, top + h]].map(([x, y]) =>
    [sx + x * Math.cos(a) - y * Math.sin(a), sy + x * Math.sin(a) + y * Math.cos(a)]);
  const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]);
  return { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
}

function drawSelection(p, o) {
  const b = objectScreenBox(p, o);
  const pad = o.type === 'rect' || o.type === 'image' ? 0 : 3;
  svgEl('rect', { class: 'selection', x: b.x - pad, y: b.y - pad, width: b.w + pad * 2, height: b.h + pad * 2 }, p.svg);
  if (o.type === 'rect' || o.type === 'image') {
    svgEl('rect', { class: 'handle', 'data-handle': 'se', x: b.x + b.w - 5, y: b.y + b.h - 5, width: 10, height: 10, rx: 2 }, p.svg);
  }
}

// ---------- History ----------
function snapshot() {
  return JSON.stringify(state.pages.map((p) => ({ e: p.extraRotate, d: p.deleted, o: p.objects })));
}

function restore(snap) {
  const data = JSON.parse(snap);
  state.pages.forEach((p, i) => {
    const changedRotation = p.extraRotate !== data[i].e;
    p.extraRotate = data[i].e;
    p.deleted = data[i].d;
    p.objects = data[i].o;
    if (changedRotation) layoutPage(p); else drawOverlay(p);
  });
  state.selected = null;
  updatePageLabels();
  state.pages.forEach(drawOverlay);
  updateButtons();
}

function commit(before) {
  state.undo.push(before);
  if (state.undo.length > 100) state.undo.shift();
  state.redo = [];
  updateButtons();
}

function undo() {
  if (!state.undo.length) return;
  closeTextEditor(true);
  state.redo.push(snapshot());
  restore(state.undo.pop());
}

function redo() {
  if (!state.redo.length) return;
  closeTextEditor(true);
  state.undo.push(snapshot());
  restore(state.redo.pop());
}

function updateButtons() {
  els.undo.disabled = !state.undo.length;
  els.redo.disabled = !state.redo.length;
  els.del.disabled = !state.selected;
  els.zoomLabel.textContent = Math.round(state.zoom * 100) + '%';
  els.zoomOut.disabled = state.zoom <= ZOOMS[0];
  els.zoomIn.disabled = state.zoom >= ZOOMS[ZOOMS.length - 1];
}

// ---------- Selection ----------
function getSelected() {
  const s = state.selected;
  if (!s) return null;
  const o = s.page.objects.find((x) => x.id === s.id);
  return o ? { p: s.page, o } : null;
}

function select(p, id) {
  const prev = state.selected?.page;
  state.selected = id ? { page: p, id } : null;
  if (prev && prev !== p) drawOverlay(prev);
  if (p) drawOverlay(p);
  const sel = getSelected();
  if (sel) syncPropsFrom(sel.o);
  updateButtons();
}

function deleteSelected() {
  const sel = getSelected();
  if (!sel) return;
  const before = snapshot();
  sel.p.objects = sel.p.objects.filter((x) => x !== sel.o);
  state.selected = null;
  drawOverlay(sel.p);
  commit(before);
}

// Reflect a selected object's style in the toolbar.
function syncPropsFrom(o) {
  if (o.color) els.color.value = o.color;
  if (o.type === 'text') { els.font.value = o.font; els.fontSize.value = o.size; }
  if (o.width) els.strokeWidth.value = o.width;
}

// Apply a toolbar change to the selected object.
function applyPropToSelected(prop) {
  const sel = getSelected();
  if (!sel) return;
  const { o, p } = sel;
  const before = snapshot();
  let changed = false;
  if (prop === 'color' && 'color' in o) { o.color = els.color.value; changed = true; }
  if (prop === 'font' && o.type === 'text') { o.font = els.font.value; changed = true; }
  if (prop === 'fontSize' && o.type === 'text') { o.size = clamp(+els.fontSize.value || 16, 4, 200); changed = true; }
  if (prop === 'strokeWidth' && 'width' in o) { o.width = +els.strokeWidth.value; changed = true; }
  if (changed) { drawOverlay(p); commit(before); }
}

// ---------- Tools ----------
function setTool(tool) {
  closeTextEditor(false);
  state.tool = tool;
  if (tool !== 'image') state.pendingImage = null;
  document.querySelectorAll('.tool[data-tool]').forEach((b) => b.classList.toggle('active', b.dataset.tool === tool));
  els.imageBtn.classList.toggle('active', tool === 'image');
  els.viewer.className = 'viewer tool-' + tool;
  if (tool !== 'select') select(null, null);
}

function attachPointerHandlers(p) {
  const svg = p.svg;
  let drag = null;

  svg.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    if (textEditor) { closeTextEditor(false); if (state.tool === 'text') return; }
    const [x, y] = pointerPos(e, svg);
    const tool = state.tool;

    if (tool === 'select') {
      const handle = e.target.closest('.handle');
      const objEl = e.target.closest('.obj');
      const sel = getSelected();
      if (handle && sel && sel.p === p) {
        drag = { kind: 'resize', o: sel.o, before: snapshot(), start: [x, y], orig: { ...sel.o } };
      } else if (objEl) {
        const o = p.objects.find((q) => q.id === objEl.dataset.id);
        // Double-click / double-tap on text opens it for editing.
        const now = Date.now();
        if (o.type === 'text' && lastTap.id === o.id && now - lastTap.t < 450) {
          lastTap = { id: null, t: 0 };
          e.preventDefault();
          openTextEditor(p, 0, 0, o);
          return;
        }
        lastTap = { id: o.id, t: now };
        if (sel?.o !== o) select(p, o.id);
        drag = { kind: 'move', o, before: snapshot(), start: [x, y], orig: JSON.parse(JSON.stringify(o)), moved: false };
      } else {
        select(null, null);
        return; // let the page scroll on touch devices
      }
    } else if (tool === 'text') {
      e.preventDefault();
      openTextEditor(p, x, y, null);
      return;
    } else if (tool === 'draw') {
      const o = { id: uid(), type: 'path', points: [toPdf(p, x, y)], color: els.color.value, width: +els.strokeWidth.value };
      drag = { kind: 'draw', o, before: snapshot(), last: [x, y] };
      p.objects.push(o);
      drawOverlay(p);
    } else if (tool === 'highlight' || tool === 'whiteout' || tool === 'box') {
      const [px, py] = toPdf(p, x, y);
      const o = { id: uid(), type: 'rect', kind: tool, x1: px, y1: py, x2: px, y2: py };
      if (tool === 'box') { o.color = els.color.value; o.width = +els.strokeWidth.value; }
      drag = { kind: 'rect', o, before: snapshot() };
      p.objects.push(o);
      drawOverlay(p);
    } else if (tool === 'image' && state.pendingImage) {
      placeImage(p, x, y);
      return;
    } else {
      return;
    }
    e.preventDefault();
    svg.setPointerCapture(e.pointerId);
  });

  svg.addEventListener('pointermove', (e) => {
    if (!drag) return;
    const [x, y] = pointerPos(e, svg);
    const o = drag.o;
    if (drag.kind === 'draw') {
      if (Math.hypot(x - drag.last[0], y - drag.last[1]) < 1.5) return;
      drag.last = [x, y];
      o.points.push(toPdf(p, x, y));
      drawOverlay(p);
    } else if (drag.kind === 'rect') {
      [o.x2, o.y2] = toPdf(p, clamp(x, 0, p.viewport.width), clamp(y, 0, p.viewport.height));
      drawOverlay(p);
    } else if (drag.kind === 'move') {
      const [ax, ay] = toPdf(p, ...drag.start);
      const [bx, by] = toPdf(p, x, y);
      const dx = bx - ax, dy = by - ay;
      if (!drag.moved && Math.hypot(x - drag.start[0], y - drag.start[1]) < 3) return;
      drag.moved = true;
      moveObject(o, drag.orig, dx, dy);
      drawOverlay(p);
    } else if (drag.kind === 'resize') {
      resizeObject(p, o, drag.orig, x, y);
      drawOverlay(p);
    }
  });

  const end = (e) => {
    if (!drag) return;
    const d = drag;
    drag = null;
    if (svg.hasPointerCapture(e.pointerId)) svg.releasePointerCapture(e.pointerId);
    if (d.kind === 'rect') {
      const r = screenRect(p, d.o);
      if (r.w < 3 || r.h < 3) { p.objects = p.objects.filter((q) => q !== d.o); drawOverlay(p); return; }
    }
    if (d.kind === 'draw' && d.o.points.length === 1) {
      // A single tap draws a dot.
      const [x, y] = d.o.points[0];
      d.o.points.push([x + 0.01, y + 0.01]);
      drawOverlay(p);
    }
    if (d.kind === 'move' && !d.moved) return;
    commit(d.before);
  };
  svg.addEventListener('pointerup', end);
  svg.addEventListener('pointercancel', end);

  // Stop the browser moving focus away from the text box we just opened.
  svg.addEventListener('mousedown', (e) => e.preventDefault());
}

let lastTap = { id: null, t: 0 };

function moveObject(o, orig, dx, dy) {
  if (o.type === 'rect' || o.type === 'image') {
    o.x1 = orig.x1 + dx; o.x2 = orig.x2 + dx; o.y1 = orig.y1 + dy; o.y2 = orig.y2 + dy;
  } else if (o.type === 'text') {
    o.x = orig.x + dx; o.y = orig.y + dy;
  } else if (o.type === 'path') {
    o.points = orig.points.map(([x, y]) => [x + dx, y + dy]);
  }
}

// Drag the bottom-right corner (as seen on screen) of a rect or image.
function resizeObject(p, o, orig, x, y) {
  const r = screenRect(p, orig);
  const nx = Math.max(x, r.x + 8);
  let ny = Math.max(y, r.y + 8);
  if (o.type === 'image') {
    // keep the aspect ratio of images
    const ratio = r.h / r.w;
    ny = r.y + (nx - r.x) * ratio;
  }
  const [x1, y1] = toPdf(p, r.x, r.y);
  const [x2, y2] = toPdf(p, nx, ny);
  Object.assign(o, { x1, y1, x2, y2 });
}

// ---------- Text editing ----------
function openTextEditor(p, x, y, existing) {
  closeTextEditor(false);
  const ta = document.createElement('textarea');
  ta.className = 'text-editor';
  ta.spellcheck = false;
  const o = existing || {
    id: uid(), type: 'text', text: '', color: els.color.value, font: els.font.value,
    size: clamp(+els.fontSize.value || 16, 4, 200), rot: viewRotation(p), x: 0, y: 0,
  };
  const z = state.zoom;
  const f = FONT_CSS[o.font];
  let left = x, top = y;
  if (existing) {
    const [sx, sy] = toScreen(p, o.x, o.y);
    const angle = mod360(viewRotation(p) - o.rot);
    if (angle === 0) { left = sx; top = sy - o.size * z * ASCENT; }
    else { const b = objectScreenBox(p, o); left = b.x; top = b.y; }
    ta.value = o.text;
  }
  Object.assign(ta.style, {
    left: left + 'px', top: top + 'px', color: o.color, fontFamily: f.family, fontWeight: f.weight,
    fontSize: o.size * z + 'px',
  });
  const autosize = () => {
    ta.style.width = '0px'; ta.style.height = '0px';
    ta.style.width = Math.max(ta.scrollWidth + 8, 60) + 'px';
    ta.style.height = ta.scrollHeight + 'px';
  };
  ta.addEventListener('input', autosize);
  ta.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Escape') { closeTextEditor(!existing); }
    if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { closeTextEditor(false); }
  });
  ta.addEventListener('blur', () => setTimeout(() => { if (textEditor?.ta === ta) closeTextEditor(false); }, 0));
  p.box.appendChild(ta);

  // Hide the original while editing so it doesn't show twice.
  if (existing) p.svg.querySelector(`[data-id="${o.id}"]`)?.setAttribute('visibility', 'hidden');

  textEditor = { ta, p, o, existing: !!existing, left, top };
  autosize();
  ta.focus();
}

function closeTextEditor(cancel) {
  if (!textEditor) return;
  const { ta, p, o, existing, left, top } = textEditor;
  textEditor = null;
  ta.remove();
  const text = ta.value.replace(/\s+$/, '');
  if (cancel) { drawOverlay(p); return; }

  const before = snapshot();
  if (!text) {
    if (existing) { p.objects = p.objects.filter((q) => q !== o); commit(before); }
    drawOverlay(p);
    return;
  }
  if (existing) {
    if (o.text === text) { drawOverlay(p); return; }
    o.text = text;
  } else {
    // Baseline of the first line sits ASCENT below the top of the editor.
    [o.x, o.y] = toPdf(p, left, top + o.size * state.zoom * ASCENT);
    o.text = text;
    p.objects.push(o);
  }
  commit(before);
  select(p, o.id);
}

// ---------- Images ----------
async function loadImage(file) {
  try {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.src = url;
    await img.decode();
    let bytes, mime = file.type;
    if (mime === 'image/png' || mime === 'image/jpeg') {
      bytes = new Uint8Array(await file.arrayBuffer());
    } else {
      // Convert other formats (WebP, GIF, SVG…) to PNG, which PDFs can embed.
      const c = document.createElement('canvas');
      c.width = img.naturalWidth || 300; c.height = img.naturalHeight || 300;
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      const blob = await new Promise((r) => c.toBlob(r, 'image/png'));
      bytes = new Uint8Array(await blob.arrayBuffer());
      mime = 'image/png';
    }
    const id = 'img' + state.nextId++;
    state.images.set(id, { bytes, mime, url, w: img.naturalWidth || 300, h: img.naturalHeight || 300 });
    state.pendingImage = id;
    setTool('image');
    toast('Click on a page to place the image.');
  } catch (err) {
    console.error(err);
    toast('That image could not be loaded.', true);
  }
}

function placeImage(p, x, y) {
  const img = state.images.get(state.pendingImage);
  const z = state.zoom;
  const maxW = Math.min(200, p.viewport.width / z * 0.6);
  const w = Math.min(img.w * 0.75, maxW) * z;   // screen px
  const h = w * (img.h / img.w);
  const sx = clamp(x - w / 2, 0, Math.max(0, p.viewport.width - w));
  const sy = clamp(y - h / 2, 0, Math.max(0, p.viewport.height - h));
  const [x1, y1] = toPdf(p, sx, sy);
  const [x2, y2] = toPdf(p, sx + w, sy + h);
  const before = snapshot();
  const o = { id: uid(), type: 'image', imgId: state.pendingImage, x1, y1, x2, y2, rot: viewRotation(p) };
  p.objects.push(o);
  commit(before);
  setTool('select');
  select(p, o.id);
}

// ---------- Pages ----------
function rotatePage(p, delta) {
  closeTextEditor(false);
  const before = snapshot();
  p.extraRotate = mod360(p.extraRotate + delta);
  layoutPage(p);
  commit(before);
}

function deletePage(p) {
  if (state.pages.filter((q) => !q.deleted).length <= 1) return;
  closeTextEditor(false);
  const before = snapshot();
  p.deleted = true;
  if (state.selected?.page === p) state.selected = null;
  updatePageLabels();
  commit(before);
  toast('Page deleted. Press Undo to bring it back.');
}

function setZoom(z) {
  closeTextEditor(false);
  const main = els.viewer.parentElement;
  const ratio = main.scrollTop / Math.max(1, main.scrollHeight);
  state.zoom = z;
  for (const p of state.pages) layoutPage(p);
  main.scrollTop = ratio * main.scrollHeight;
  updateButtons();
}

// ---------- Export ----------
async function download() {
  closeTextEditor(false);
  setLoading(true, 'Preparing your PDF…');
  try {
    const doc = await PDFDocument.load(state.bytes, { ignoreEncryption: true });
    const docPages = doc.getPages();
    const fonts = {};
    const embeddedImages = new Map();
    let replacedChars = false;

    const getFont = async (name) => (fonts[name] ??= await doc.embedFont(StandardFonts[name]));
    const getImage = async (id) => {
      if (!embeddedImages.has(id)) {
        const img = state.images.get(id);
        embeddedImages.set(id, img.mime === 'image/png' ? await doc.embedPng(img.bytes) : await doc.embedJpg(img.bytes));
      }
      return embeddedImages.get(id);
    };

    for (const p of state.pages) {
      if (p.deleted) continue;
      const page = docPages[p.index];
      if (p.extraRotate) page.setRotation(degrees(viewRotation(p)));
      if (!p.objects.length) continue;

      // Isolate the original content so leftover graphics state can't shift our drawings.
      const ctx = doc.context;
      const start = ctx.register(ctx.contentStream([pushGraphicsState()]));
      const stop = ctx.register(ctx.contentStream([popGraphicsState()]));
      page.node.wrapContentStreams(start, stop);

      for (const o of p.objects) {
        if (o.type === 'rect') {
          const x = Math.min(o.x1, o.x2), y = Math.min(o.y1, o.y2);
          const width = Math.abs(o.x2 - o.x1), height = Math.abs(o.y2 - o.y1);
          if (o.kind === 'whiteout') {
            page.drawRectangle({ x, y, width, height, color: rgb(1, 1, 1) });
          } else if (o.kind === 'highlight') {
            page.drawRectangle({ x, y, width, height, color: hexToRgb(HIGHLIGHT_COLOR), opacity: 0.45, blendMode: BlendMode.Multiply });
          } else {
            page.drawRectangle({ x, y, width, height, borderColor: hexToRgb(o.color), borderWidth: o.width });
          }
        } else if (o.type === 'path') {
          // drawSvgPath flips the y axis, so negate y to stay in PDF coordinates.
          const d = o.points.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(2)} ${(-y).toFixed(2)}`).join(' ');
          page.drawSvgPath(d, { x: 0, y: 0, borderColor: hexToRgb(o.color), borderWidth: o.width, borderLineCap: LineCapStyle.Round });
        } else if (o.type === 'text') {
          const font = await getFont(o.font);
          const supported = new Set(font.getCharacterSet());
          const text = [...o.text].map((ch) => {
            if (ch === '\n' || supported.has(ch.codePointAt(0))) return ch;
            replacedChars = true;
            return '?';
          }).join('');
          page.drawText(text, { x: o.x, y: o.y, size: o.size, font, color: hexToRgb(o.color),
            lineHeight: o.size * LINE_HEIGHT, rotate: degrees(o.rot) });
        } else if (o.type === 'image') {
          const img = await getImage(o.imgId);
          const xmin = Math.min(o.x1, o.x2), xmax = Math.max(o.x1, o.x2);
          const ymin = Math.min(o.y1, o.y2), ymax = Math.max(o.y1, o.y2);
          const xs = xmax - xmin, ys = ymax - ymin;
          // pdf-lib rotates around the image's bottom-left corner; pick that corner so
          // the rotated image fills the same box that was shown on screen.
          const place = {
            0:   { x: xmin, y: ymin, width: xs, height: ys },
            90:  { x: xmax, y: ymin, width: ys, height: xs },
            180: { x: xmax, y: ymax, width: xs, height: ys },
            270: { x: xmin, y: ymax, width: ys, height: xs },
          }[o.rot];
          page.drawImage(img, { ...place, rotate: degrees(o.rot) });
        }
      }
    }

    // Remove deleted pages last, highest index first.
    state.pages.filter((p) => p.deleted).map((p) => p.index).sort((a, b) => b - a).forEach((i) => doc.removePage(i));

    const out = await doc.save();
    const blob = new Blob([out], { type: 'application/pdf' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = state.fileName.replace(/\.pdf$/i, '') + '-edited.pdf';
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 10000);
    toast(replacedChars
      ? 'Downloaded. Some characters aren’t supported by the built-in fonts and were replaced with “?”.'
      : 'Your edited PDF has been downloaded.');
  } catch (err) {
    console.error(err);
    toast('Sorry, the PDF could not be saved: ' + (err.message || err), true);
  } finally {
    setLoading(false);
  }
}

// ---------- Wiring ----------
els.dropzone.addEventListener('click', () => els.fileInput.click());
els.dropzone.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); els.fileInput.click(); } });
els.open.addEventListener('click', () => {
  if (state.undo.length && !confirmDiscard()) return;
  els.fileInput.click();
});
els.fileInput.addEventListener('change', () => openFile(els.fileInput.files[0]));

function confirmDiscard() {
  return window.confirm('Open another file? Edits you haven’t downloaded will be lost.');
}

// Drag & drop anywhere on the page.
['dragenter', 'dragover'].forEach((ev) => document.addEventListener(ev, (e) => {
  if (![...(e.dataTransfer?.types || [])].includes('Files')) return;
  e.preventDefault();
  els.dropzone.classList.add('drag');
}));
['dragleave', 'drop'].forEach((ev) => document.addEventListener(ev, (e) => {
  if (ev === 'dragleave' && e.relatedTarget) return;
  els.dropzone.classList.remove('drag');
}));
document.addEventListener('drop', (e) => {
  const file = e.dataTransfer?.files?.[0];
  if (!file) return;
  e.preventDefault();
  if (file.type.startsWith('image/') && state.pdf) { loadImage(file); return; }
  if (state.undo.length && !confirmDiscard()) return;
  openFile(file);
});

document.querySelectorAll('.tool[data-tool]').forEach((b) => b.addEventListener('click', () => setTool(b.dataset.tool)));
els.imageBtn.addEventListener('click', () => els.imageInput.click());
els.imageInput.addEventListener('change', () => { if (els.imageInput.files[0]) loadImage(els.imageInput.files[0]); els.imageInput.value = ''; });

els.color.addEventListener('change', () => applyPropToSelected('color'));
els.font.addEventListener('change', () => applyPropToSelected('font'));
els.fontSize.addEventListener('change', () => applyPropToSelected('fontSize'));
els.strokeWidth.addEventListener('change', () => applyPropToSelected('strokeWidth'));

els.undo.addEventListener('click', undo);
els.redo.addEventListener('click', redo);
els.del.addEventListener('click', deleteSelected);
els.zoomIn.addEventListener('click', () => setZoom(ZOOMS.find((z) => z > state.zoom) ?? state.zoom));
els.zoomOut.addEventListener('click', () => setZoom([...ZOOMS].reverse().find((z) => z < state.zoom) ?? state.zoom));
els.download.addEventListener('click', download);

document.addEventListener('keydown', (e) => {
  if (!state.pdf) return;
  const typing = e.target.matches('input, textarea, select');
  const mod = e.ctrlKey || e.metaKey;
  if (mod && e.key.toLowerCase() === 'z' && !typing) { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
  if (mod && e.key.toLowerCase() === 'y' && !typing) { e.preventDefault(); redo(); return; }
  if (mod && e.key.toLowerCase() === 's') { e.preventDefault(); download(); return; }
  if (typing || mod || e.altKey) return;
  if (e.key === 'Delete' || e.key === 'Backspace') { if (state.selected) { e.preventDefault(); deleteSelected(); } return; }
  if (e.key === 'Escape') { setTool('select'); select(null, null); return; }
  const keyTool = { v: 'select', t: 'text', d: 'draw', h: 'highlight', w: 'whiteout', r: 'box' }[e.key.toLowerCase()];
  if (keyTool) setTool(keyTool);
  if (e.key.toLowerCase() === 'i') els.imageInput.click();
});

window.addEventListener('beforeunload', (e) => {
  if (state.undo.length) { e.preventDefault(); e.returnValue = ''; }
});
