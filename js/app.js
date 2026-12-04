// PDF Editor — everything runs in the browser.
// pdf.js renders the pages; pdf-lib writes the edits into the downloaded PDF.
//
// All edit objects are stored in PDF user-space coordinates (points, origin at
// the bottom-left of the unrotated page). The on-screen overlay converts them
// through the current pdf.js viewport, so zooming and rotating pages keeps every
// edit in the right place, and export needs no conversion at all.

import * as pdfjsLib from '../vendor/pdfjs/pdf.min.mjs';
import * as indic from './indic.js';
import { applyActualText } from './actualtext.js';
import * as translit from './translit.js';

const VENDOR = new URL('../vendor/pdfjs/', import.meta.url).href;
pdfjsLib.GlobalWorkerOptions.workerSrc = VENDOR + 'pdf.worker.min.mjs';

const { PDFDocument, StandardFonts, rgb, degrees, BlendMode, LineCapStyle,
        pushGraphicsState, popGraphicsState } = window.PDFLib;

const SVG_NS = 'http://www.w3.org/2000/svg';
const ZOOMS = [0.25, 0.5, 0.75, 1, 1.25, 1.5, 2, 2.5, 3, 4];
const SANS = 'Helvetica, Arial, "Liberation Sans", sans-serif';
const SERIF = '"Times New Roman", Times, "Liberation Serif", serif';
const MONO = '"Courier New", Courier, "Liberation Mono", monospace';
const FONT_CSS = {
  Helvetica:            { family: SANS, weight: 400, style: 'normal' },
  HelveticaBold:        { family: SANS, weight: 700, style: 'normal' },
  HelveticaOblique:     { family: SANS, weight: 400, style: 'italic' },
  HelveticaBoldOblique: { family: SANS, weight: 700, style: 'italic' },
  TimesRoman:           { family: SERIF, weight: 400, style: 'normal' },
  TimesRomanBold:       { family: SERIF, weight: 700, style: 'normal' },
  TimesRomanItalic:     { family: SERIF, weight: 400, style: 'italic' },
  TimesRomanBoldItalic: { family: SERIF, weight: 700, style: 'italic' },
  Courier:              { family: MONO, weight: 400, style: 'normal' },
  CourierBold:          { family: MONO, weight: 700, style: 'normal' },
  CourierOblique:       { family: MONO, weight: 400, style: 'italic' },
  CourierBoldOblique:   { family: MONO, weight: 700, style: 'italic' },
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
  nudgeGroup: $('nudgeGroup'),
  fbDialog: $('fbDialog'), fbForm: $('fbForm'), fbMessage: $('fbMessage'), fbEmail: $('fbEmail'), fbSend: $('fbSend'), fbStatus: $('fbStatus'), history: $('history'), lpResume: $('lpResume'), lpResumeName: $('lpResumeName'), brandLink: $('brandLink'),
  lineBtn: $('lineBtn'), lineMenu: $('lineMenu'), lmStyles: $('lmStyles'), lmDoc: $('lmDoc'), lmWidth: $('lmWidth'),
  lmWidthNum: $('lmWidthNum'), lmChips: $('lmChips'), lmColors: $('lmColors'), lmColor: $('lmColor'), lmPreview: $('lmPreview'),
  pop: $('pop'), popTitle: $('popTitle'), popFontCard: $('popFontCard'), popDetected: $('popDetected'),
  popBadge: $('popBadge'), popMapped: $('popMapped'), popText: $('popText'), popFamily: $('popFamily'),
  popBold: $('popBold'), popItalic: $('popItalic'), popSize: $('popSize'), popColor: $('popColor'),
  popLang: $('popLang'), popWarn: $('popWarn'), popCands: $('popCands'), popTlLang: $('popTlLang'), popTlHint: $('popTlHint'), popRemove: $('popRemove'), popCancel: $('popCancel'), popApply: $('popApply'), popClose: $('popClose'),
  tip: $('hoverTip'), tipFont: $('tipFont'), editHint: $('editHint'), editHintClose: $('editHintClose'), lineStyle: $('lineStyle'), docStyleOpt: $('docStyleOpt'),
  preview: $('preview'), previewPages: $('previewPages'), previewInfo: $('previewInfo'),
  tabs: $('tabs'), tabEdit: $('tabEdit'), tabPreview: $('tabPreview'), previewDownload: $('previewDownload'), previewBack: $('previewBack'), color: $('color'), font: $('font'), fontSize: $('fontSize'), strokeWidth: $('strokeWidth'), checkMark: $('checkMark'),
  undo: $('undoBtn'), redo: $('redoBtn'), del: $('deleteBtn'),
  zoomIn: $('zoomIn'), zoomOut: $('zoomOut'), zoomLabel: $('zoomLabel'),
  open: $('openBtn'), download: $('downloadBtn'), imageBtn: $('imageBtn'),
  toast: $('toast'), loading: $('loading'), loadingText: $('loadingText'),
  notPdf: $('notPdfDialog'), nfWhat: $('nfWhat'), nfTip: $('nfTip'), nfChoose: $('nfChoose'),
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
  dragId: null,       // item currently being dragged (drawn lifted)
  version: 0,         // bumps on every change, so Preview knows when to rebuild
  lineStyle: 'solid', // solid | dashed | dotted | doc
  docLineStyle: null, // style copied from a line in the document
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

// ---------- Anonymous usage counts ----------
// Only counts like "a PDF was opened" or "the Line tool was used" are sent, never anything
// from the file. Skipped when the browser asks not to be tracked, or when there is no server.
const TRACK = navigator.doNotTrack !== '1' && window.doNotTrack !== '1' &&
  /^https?:$/.test(location.protocol) && !location.hostname.endsWith('github.io');
function track(type, tool) {
  if (!TRACK) return;
  const body = JSON.stringify(tool ? { type: 'tool', tool } : { type });
  try {
    if (!navigator.sendBeacon?.('/api/event', new Blob([body], { type: 'application/json' }))) {
      fetch('/api/event', { method: 'POST', body, headers: { 'Content-Type': 'application/json' }, keepalive: true }).catch(() => {});
    }
  } catch { /* counting must never break the app */ }
}
const toolsUsed = new Set(); // count each tool once per opened file
function trackTool(tool) {
  if (toolsUsed.has(tool)) return;
  toolsUsed.add(tool);
  track('tool', tool);
}
try {
  if (!sessionStorage.getItem('pl.visit')) { sessionStorage.setItem('pl.visit', '1'); track('visit'); }
} catch { track('visit'); }

// Report the app's own errors (not those from browser extensions), at most 5 per visit.
let errorsSent = 0;
function reportError(message, where) {
  if (!TRACK || errorsSent >= 5 || !message) return;
  errorsSent++;
  fetch('/api/error', { method: 'POST', headers: { 'Content-Type': 'application/json' }, keepalive: true,
    body: JSON.stringify({ message: String(message).slice(0, 300), where: String(where || '').slice(0, 200) }) }).catch(() => {});
}
window.addEventListener('error', (e) => {
  if (e.filename && !e.filename.startsWith(location.origin)) return;
  reportError(e.message, `${(e.filename || '').replace(location.origin, '')}:${e.lineno || 0}`);
});
window.addEventListener('unhandledrejection', (e) => {
  const r = e.reason;
  if (r?.name === 'RenderingCancelledException') return;
  reportError(r?.message || String(r), (r?.stack || '').split('\n')[1]?.trim().replace(location.origin, ''));
});

// ---------- Loading a PDF ----------
// ---------- Not a PDF? Say what it is ----------
// Looks at the first bytes of the file (not just its name), so a photo renamed to .pdf is caught too.
async function whatIsFile(file) {
  const head = new Uint8Array(await file.slice(0, 1024).arrayBuffer());
  const ascii = String.fromCharCode(...head);
  if (ascii.includes('%PDF-')) return null; // a PDF
  const ext = (file.name.match(/\.([a-z0-9]{1,5})$/i)?.[1] || '').toLowerCase();
  const starts = (...b) => b.every((v, i) => head[i] === v);
  const type = file.type || '';
  const image = (name) => ({ kind: 'image', label: `a photo or image (${name})` });
  if (starts(0xff, 0xd8, 0xff)) return image('JPG');
  if (starts(0x89, 0x50, 0x4e, 0x47)) return image('PNG');
  if (ascii.startsWith('GIF8')) return image('GIF');
  if (ascii.startsWith('RIFF') && ascii.slice(8, 12) === 'WEBP') return image('WebP');
  if (/^ftyp(heic|heix|hevc|mif1|msf1)/.test(ascii.slice(4, 12))) return image('HEIC');
  if (ascii.startsWith('BM')) return image('BMP');
  if (starts(0x49, 0x49, 0x2a, 0x00) || starts(0x4d, 0x4d, 0x00, 0x2a)) return image('TIFF');
  if (/<svg[\s>]/i.test(ascii) || ext === 'svg') return image('SVG');
  const office = {
    docx: ['word', 'a Word document'], doc: ['word', 'a Word document'], odt: ['word', 'a text document (ODT)'], rtf: ['word', 'a Word/RTF document'],
    xlsx: ['excel', 'an Excel spreadsheet'], xls: ['excel', 'an Excel spreadsheet'], ods: ['excel', 'a spreadsheet (ODS)'], csv: ['excel', 'a CSV spreadsheet'],
    pptx: ['ppt', 'a PowerPoint presentation'], ppt: ['ppt', 'a PowerPoint presentation'], odp: ['ppt', 'a presentation (ODP)'],
  };
  if (office[ext]) return { kind: office[ext][0], label: office[ext][1] };
  if (/^(video)\//.test(type) || /^(mp4|mov|avi|mkv|webm|3gp)$/.test(ext)) return { kind: 'other', label: 'a video' };
  if (/^(audio)\//.test(type) || /^(mp3|wav|m4a|aac|ogg|opus)$/.test(ext)) return { kind: 'other', label: 'an audio file' };
  if (starts(0x50, 0x4b, 0x03, 0x04) || /^(zip|rar|7z)$/.test(ext)) return { kind: 'zip', label: 'a ZIP or compressed file' };
  if (/^(txt|md|json|xml|html?)$/.test(ext) || type.startsWith('text/')) return { kind: 'word', label: 'a text file' };
  if (ext === 'pdf') return { kind: 'broken', label: 'a file named .pdf that isn’t really a PDF' };
  return { kind: 'other', label: ext ? `a .${ext.toUpperCase()} file` : 'a file that isn’t a PDF' };
}

const NOT_PDF_TIPS = {
  image: 'To edit a photo or scan, first save it as a PDF. On most phones: open the photo, tap Share or Print, and choose “Save as PDF”. On a computer, print it and choose “Microsoft Print to PDF” or “Save as PDF”.',
  word: 'In Word or Google Docs choose File → Save As (or Download) → PDF, then open that PDF here.',
  excel: 'In Excel or Google Sheets choose File → Save As (or Download) → PDF, then open that PDF here.',
  ppt: 'In PowerPoint or Google Slides choose File → Save As (or Download) → PDF, then open that PDF here.',
  zip: 'If the PDF is inside the ZIP file, unzip it first and then open the PDF here.',
  broken: 'The file may be damaged or only renamed. Try downloading or exporting it again as a PDF.',
  other: 'PDFsLab edits PDF files only. Save or export your document as a PDF, then open it here.',
};

function showNotPdf(file, what) {
  els.nfWhat.textContent = '';
  els.nfWhat.append('You chose ', Object.assign(document.createElement('b'), { textContent: file.name || 'a file' }),
    `, which is ${what.label}. PDFsLab only opens PDF files.`);
  els.nfTip.textContent = NOT_PDF_TIPS[what.kind] || NOT_PDF_TIPS.other;
  track('notpdf');
  if (els.notPdf.showModal) els.notPdf.showModal(); else toast('Please upload a PDF file.', true);
}

async function openFile(file) {
  if (!file) return;
  const what = await whatIsFile(file).catch(() => null);
  if (what) {
    els.fileInput.value = '';
    showNotPdf(file, what);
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
      fontExtraProperties: true, // gives us real font names for detection
    }).promise;

    // Make sure pdf-lib can read it too, so problems show up now rather than at download.
    const check = await PDFDocument.load(bytes, { ignoreEncryption: true });
    if (check.isEncrypted) {
      const e = new Error('encrypted');
      e.name = 'PasswordException';
      throw e;
    }

    state.pdf?.loadingTask?.destroy();
    for (const img of state.images.values()) URL.revokeObjectURL(img.url);
    Object.assign(state, {
      fileName: file.name, bytes, pdf, pages: [], images: new Map(), typeLang: undefined,
      selected: null, pendingImage: null, undo: [], redo: [],
    });

    for (let i = 0; i < pdf.numPages; i++) {
      const pdfPage = await pdf.getPage(i + 1);
      state.pages.push({
        index: i, pdfPage, baseRotate: pdfPage.rotate, extraRotate: 0,
        deleted: false, objects: [], viewport: null, lines: null, vlines: [], linesLoading: false,
        wrap: null, box: null, canvas: null, svg: null, renderTask: null, renderedKey: null,
      });
    }

    Object.assign(preview, { bytes: null, version: -1 });
    state.editScroll = 0;
    toolsUsed.clear();
    track('open');
    showEditor(true);
    // Task pages (e.g. /sign-pdf/) open the editor with their tool ready.
    setTool(document.body.dataset.startTool || 'select');
    updateButtons();
    // Give the browser's Back button somewhere to go: Back returns to the landing page.
    if (history.state?.view) history.replaceState({ view: 'editor' }, '');
    else history.pushState({ view: 'editor' }, '');
  } catch (err) {
    console.error(err);
    if (err?.name !== 'PasswordException') reportError('Could not open PDF: ' + (err?.message || err), 'openFile');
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
    if (LINE_TOOLS.has(state.tool)) loadLines(p);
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
  const editing = textEditor && textEditor.p === p ? textEditor : null;
  for (const o of p.objects) {
    if (editing && o === editing.target) continue; // shown as the live draft instead
    const cls = 'obj obj-' + o.type + (o.id === state.dragId ? ' dragging' : '');
    const g = svgEl('g', { class: cls, 'data-id': o.id }, svg);
    drawObject(p, o, g);
  }
  if (state.tool === 'line') {
    p.vlines.forEach((l, i) => {
      const [ax, ay] = toScreen(p, l.x1, l.y1);
      const [bx, by] = toScreen(p, l.x2, l.y2);
      svgEl('line', { class: 'vline', 'data-vline': i, x1: ax, y1: ay, x2: bx, y2: by,
        'stroke-width': Math.max(l.width * state.zoom + 8, 10) }, svg);
    });
  }
  if (state.tool === 'check' && p.checkboxes) {
    p.checkboxes.forEach((b, i) => {
      const r = screenRect(p, b);
      const pad = 3;
      svgEl('rect', { class: 'cbox' + (checkboxShowsMark(p, b) ? ' on' : ''), 'data-cbox': i,
        x: r.x - pad, y: r.y - pad, width: r.w + pad * 2, height: r.h + pad * 2, rx: 3 }, svg);
    });
  }
  if (state.tool === 'edittext' && p.lines) {
    const edited = new Set(p.objects.filter((o) => o.lineKey != null).map((o) => o.lineKey));
    for (const l of p.lines) {
      if (edited.has(l.key)) continue;
      const r = screenRect(p, lineRect(l));
      svgEl('rect', { class: 'textline', 'data-line': l.key, x: r.x, y: r.y, width: r.w, height: r.h, rx: 2 }, svg);
    }
  }
  if (editing) {
    // Live preview of the text being edited, with a dashed outline.
    const d = displayDraft(p, editing.draft);
    const shown = d.text ? d : { ...d, text: 'Type your text…', color: '#98a2b3' };
    const g = svgEl('g', { class: 'obj obj-text editing' }, svg);
    drawObject(p, shown, g);
    const b = objectScreenBox(p, shown);
    svgEl('rect', { class: 'edit-outline', x: b.x - 3, y: b.y - 3, width: b.w + 6, height: b.h + 6, rx: 3 }, svg);
  }
  const sel = state.selected;
  if (sel && sel.page === p) {
    const o = p.objects.find((x) => x.id === sel.id);
    if (o) drawSelection(p, o);
  }
}

function svgLine(p, l, parent, extra = {}) {
  const z = state.zoom;
  const [ax, ay] = toScreen(p, l.x1, l.y1);
  const [bx, by] = toScreen(p, l.x2, l.y2);
  const attrs = { x1: ax, y1: ay, x2: bx, y2: by, stroke: l.color, 'stroke-width': l.width * z,
    'stroke-linecap': l.cap || 'butt', ...extra };
  if (l.dash && l.dash.length) {
    attrs['stroke-dasharray'] = l.dash.map((d) => Math.max(d * z, 0.001)).join(' ');
    attrs['stroke-dashoffset'] = (l.phase || 0) * z;
  }
  return svgEl('line', attrs, parent);
}

function drawObject(p, o, g) {
  const z = state.zoom;
  if (o.type === 'line') {
    const [ax, ay] = toScreen(p, o.x1, o.y1);
    const [bx, by] = toScreen(p, o.x2, o.y2);
    svgEl('line', { x1: ax, y1: ay, x2: bx, y2: by, stroke: 'transparent', 'stroke-width': Math.max(o.width * z, 12), 'pointer-events': 'stroke' }, g);
    svgLine(p, o, g);
  } else if (o.type === 'rect') {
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
  } else if (o.type === 'check') {
    const r = screenRect(p, o);
    if (o.clear) {
      // Clear the old mark but keep the box's border.
      const i = Math.max(1, Math.min(r.w, r.h) * 0.14);
      svgEl('rect', { x: r.x + i, y: r.y + i, width: r.w - 2 * i, height: r.h - 2 * i, fill: '#fff' }, g);
    }
    for (const [a, b] of checkStrokes(o)) {
      const [ax, ay] = toScreen(p, a[0], a[1]), [bx, by] = toScreen(p, b[0], b[1]);
      svgEl('line', { x1: ax, y1: ay, x2: bx, y2: by, stroke: o.color, 'stroke-width': checkWidth(o) * z, 'stroke-linecap': 'round' }, g);
    }
    svgEl('rect', { x: r.x, y: r.y, width: r.w, height: r.h, class: 'hit' }, g);
  } else if (o.type === 'path') {
    const pts = o.points.map(([x, y]) => toScreen(p, x, y).map((n) => n.toFixed(1)).join(',')).join(' ');
    svgEl('polyline', { points: pts, fill: 'none', stroke: 'transparent',
      'stroke-width': Math.max(o.width * z, 12), 'pointer-events': 'stroke' }, g);
    svgEl('polyline', { points: pts, fill: 'none', stroke: o.color, 'stroke-width': o.width * z,
      'stroke-linecap': 'round', 'stroke-linejoin': 'round' }, g);
  } else if (o.type === 'text') {
    if (o.cover) {
      const r = screenRect(p, o.cover);
      svgEl('rect', { x: r.x, y: r.y, width: r.w, height: r.h, fill: o.cover.color, 'pointer-events': 'none' }, g);
      for (const l of o.lines || []) svgLine(p, l, g, { 'pointer-events': 'none' });
    }
    const [sx, sy] = toScreen(p, o.x, o.y);
    const angle = mod360(viewRotation(p) - o.rot);
    const inner = svgEl('g', { transform: `translate(${sx},${sy}) rotate(${angle})` }, g);
    const hit = svgEl('rect', { class: 'hit' }, inner);
    const f = textStyle(o);
    const t = svgEl('text', { x: 0, y: 0, fill: o.color, 'font-size': o.size * z,
      'font-family': f.family, 'font-weight': f.weight, 'font-style': f.style, style: 'white-space:pre' }, inner);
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

// How a text object looks on screen. Text in an Indian script uses the matching Noto font
// (the same one used when saving); everything else uses the standard PDF fonts.
function textStyle(o) {
  const key = indic.fontScript(o.text);
  if (!key) return FONT_CSS[o.font];
  const bold = /Bold/.test(o.font);
  if (!indic.screenFontReady(key, bold)) indic.loadScreenFont(key, bold).then(redrawAll);
  return { family: indic.familyOf(key), weight: bold ? 700 : 400, style: 'normal', key };
}

let redrawQueued = false;
function redrawAll() {
  if (redrawQueued) return;
  redrawQueued = true;
  requestAnimationFrame(() => {
    redrawQueued = false;
    for (const p of state.pages) if (p.svg) drawOverlay(p);
    positionPopover();
  });
}

const measureCtx = document.createElement('canvas').getContext('2d');
function measureText(o) {
  const f = textStyle(o);
  measureCtx.font = `${f.style} ${f.weight} ${o.size * state.zoom}px ${f.family}`;
  return Math.max(...o.text.split('\n').map((l) => measureCtx.measureText(l).width));
}

// Bounding box of an object on screen, used for the selection outline.
// The strokes of a check mark (X or ✓) inside a box, in PDF coordinates.
function checkStrokes(o) {
  if (o.mark === 'none') return [];
  const x1 = Math.min(o.x1, o.x2), x2 = Math.max(o.x1, o.x2), y1 = Math.min(o.y1, o.y2), y2 = Math.max(o.y1, o.y2);
  const w = x2 - x1, h = y2 - y1, i = Math.min(w, h) * 0.2;
  const P = (fx, fy) => [x1 + i + (w - 2 * i) * fx, y1 + i + (h - 2 * i) * fy];
  if (o.mark === 'tick') return [[P(0, 0.5), P(0.38, 0.1)], [P(0.38, 0.1), P(1, 0.95)]];
  return [[P(0, 0), P(1, 1)], [P(0, 1), P(1, 0)]];
}
const checkWidth = (o) => Math.max(0.8, Math.min(Math.abs(o.x2 - o.x1), Math.abs(o.y2 - o.y1)) * 0.11);

function objectScreenBox(p, o) {
  if (o.type === 'rect' || o.type === 'image' || o.type === 'check') return screenRect(p, o);
  if (o.type === 'line') {
    const [ax, ay] = toScreen(p, o.x1, o.y1);
    const [bx, by] = toScreen(p, o.x2, o.y2);
    const pad = (o.width * state.zoom) / 2 + 2;
    return { x: Math.min(ax, bx) - pad, y: Math.min(ay, by) - pad, w: Math.abs(bx - ax) + pad * 2, h: Math.abs(by - ay) + pad * 2 };
  }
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
  if (o.type === 'line') {
    for (const [k, x, y] of [['p1', o.x1, o.y1], ['p2', o.x2, o.y2]]) {
      const [sx, sy] = toScreen(p, x, y);
      svgEl('circle', { class: 'handle', 'data-handle': k, cx: sx, cy: sy, r: 6 }, p.svg);
    }
    return;
  }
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
  state.version++;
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
  state.version++;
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
  els.nudgeGroup.querySelectorAll('button').forEach((b) => { b.disabled = !state.selected; });
  els.zoomLabel.textContent = Math.round(state.zoom * 100) + '%';
  els.zoomLabel.title = 'Fit the page to the screen width';
  els.zoomOut.disabled = state.zoom <= MIN_ZOOM + 0.001;
  els.zoomIn.disabled = state.zoom >= MAX_ZOOM - 0.001;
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

// Move the selected item by `step` points in the direction it looks on screen.
function nudge(sx, sy, step = 1) {
  const sel = getSelected();
  if (!sel) return;
  const { p, o } = sel;
  const z = state.zoom;
  const [ax, ay] = toPdf(p, 0, 0);
  const [bx, by] = toPdf(p, sx * step * z, sy * step * z);
  const before = snapshot();
  moveObject(o, JSON.parse(JSON.stringify(o)), bx - ax, by - ay);
  drawOverlay(p);
  commit(before);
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
  if (o.width) els.strokeWidth.value = +o.width.toFixed(2);
}

// Apply a toolbar change to the selected object.
function applyPropToSelected(prop) {
  if (textEditor) { applyPropToEditor(prop); return; }
  const sel = getSelected();
  if (!sel) return;
  const { o, p } = sel;
  const before = snapshot();
  let changed = false;
  if (prop === 'color' && 'color' in o) { o.color = els.color.value; changed = true; }
  if (prop === 'font' && o.type === 'text') { o.font = els.font.value; changed = true; }
  if (prop === 'fontSize' && o.type === 'text') { o.size = clamp(+els.fontSize.value || 16, 4, 200); changed = true; }
  if (prop === 'strokeWidth' && 'width' in o) {
    o.width = clamp(+els.strokeWidth.value || 1, 0.25, 50); changed = true;
    if (o.type === 'line' && state.lineStyle !== 'doc') Object.assign(o, currentLineStyle(), { color: o.color });
  }
  if (prop === 'lineStyle' && o.type === 'line') { Object.assign(o, currentLineStyle(), { color: o.color }); changed = true; }
  if (changed) { drawOverlay(p); commit(before); }
}

// ---------- Tools ----------
// Which toolbar settings each tool uses; the others are hidden to keep the toolbar simple.
const TOOL_PROPS = {
  select: ['color', 'font', 'fontSize', 'strokeWidth'],
  text: ['color', 'font', 'fontSize'],
  draw: ['color', 'strokeWidth'],
  box: ['color', 'strokeWidth'],
  check: ['color', 'checkMark'],
};
function showToolProps(tool) {
  const want = new Set(TOOL_PROPS[tool] || []);
  let any = false;
  for (const key of ['color', 'font', 'fontSize', 'lineStyle', 'strokeWidth', 'checkMark']) {
    const label = els[key].closest('label');
    const on = want.has(key);
    label.hidden = !on;
    any ||= on;
  }
  els.color.closest('.props').hidden = !any;
}

// The Checkbox tool has its own ink colour (dark, like a pen), separate from the other tools.
let checkInk = '#1a1a1a', otherInk = null;
function setTool(tool) {
  if (tool !== 'select' && state.pdf) trackTool(tool);
  if (state.tool === 'check' && tool !== 'check') { checkInk = els.color.value; if (otherInk) els.color.value = otherInk; }
  else if (tool === 'check' && state.tool !== 'check') { otherInk = els.color.value; els.color.value = checkInk; }
  closeTextEditor(false);
  showToolProps(tool);
  if (tool !== 'line') closeLineMenu();
  state.tool = tool;
  if (tool !== 'image') state.pendingImage = null;
  document.querySelectorAll('.tool[data-tool]').forEach((b) => b.classList.toggle('active', b.dataset.tool === tool));
  els.imageBtn.classList.toggle('active', tool === 'image');
  els.viewer.className = 'viewer tool-' + tool;
  if (tool !== 'select') select(null, null);
  updateEditHint();
  if (LINE_TOOLS.has(tool)) {
    if (tool === 'check') { announced = -1; if (state.pages.every((p) => p.lines || !p.renderedKey)) announceCheckboxes(); }
    for (const p of state.pages) if (p.renderedKey) loadLines(p);
  }
  if (tool === 'edittext' && els.editHint.hidden) toast('Click text to edit · press & hold to drag it');
  for (const p of state.pages) if (p.viewport) drawOverlay(p);
  hideHoverTip();
}

// Tools that need the page's text and drawings.
const LINE_TOOLS = new Set(['edittext', 'line', 'check']);

// Things a two-finger pinch/pan should stop (a stroke the first finger began, and so on).
const dragCancellers = new Set();
const cancelAllDrags = () => { for (const c of dragCancellers) c(); };

function attachPointerHandlers(p) {
  const svg = p.svg;
  let drag = null;

  // Undo whatever the current drag has done so far.
  const cancelDrag = () => {
    if (!drag) return;
    const d = drag;
    drag = null;
    clearTimeout(d.timer);
    if (d.before && d.kind !== 'texttap' && d.kind !== 'checktap') restore(d.before);
    state.dragId = null;
    hoverDrag = false;
    els.viewer.classList.remove('is-dragging');
    for (const q of state.pages) if (q.viewport) drawOverlay(q);
  };
  dragCancellers.add(cancelDrag);

  // While moving text or drawing, a finger must not scroll the page.
  svg.addEventListener('touchmove', (e) => {
    if (drag && drag.kind !== 'texttap' && drag.kind !== 'checktap' && !(drag.kind === 'textpick' && !drag.armed && !drag.moved)) e.preventDefault();
  }, { passive: false });

  svg.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    // A second finger means pinch or pan, not another stroke.
    if (pinch || (drag && e.pointerType === 'touch')) { cancelDrag(); return; }
    if (textEditor) {
      const keepGoing = (state.tool === 'edittext' && e.target.closest('.textline, .obj-text:not(.editing)')) ||
        (state.tool === 'text' && e.target.closest('.obj-text:not(.editing)'));
      closeTextEditor(false);
      if (!keepGoing && (state.tool === 'text' || state.tool === 'edittext')) return;
    }
    const [x, y] = pointerPos(e, svg);
    const tool = state.tool;

    if (tool === 'select') {
      const handle = e.target.closest('.handle');
      const objEl = e.target.closest('.obj');
      const sel = getSelected();
      if (handle && sel && sel.p === p) {
        drag = { kind: 'resize', o: sel.o, before: snapshot(), start: [x, y], orig: { ...sel.o }, handle: handle.dataset.handle };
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
      const objEl = e.target.closest('.obj-text');
      const o = objEl && p.objects.find((q) => q.id === objEl.dataset.id);
      // On touch screens wait for the finger to lift, so a swipe can scroll the page instead.
      if (e.pointerType === 'touch') { drag = { kind: 'texttap', o, x, y, start: [x, y] }; return; }
      e.preventDefault();
      if (o) openTextEditor(p, 0, 0, o); // clicking existing text edits it
      else openTextEditor(p, x, y, null);
      return;
    } else if (tool === 'edittext') {
      // Click to edit; drag to move (works on the PDF's own text as well).
      const lineEl = e.target.closest('.textline');
      const objEl = e.target.closest('.obj-text');
      const o = objEl && p.objects.find((q) => q.id === objEl.dataset.id);
      const l = !o && lineEl && p.lines.find((q) => q.key === +lineEl.dataset.line);
      if (!o && !l) return;
      drag = { kind: 'textpick', o, l, before: snapshot(), start: [x, y], moved: false, armed: false,
        touch: e.pointerType === 'touch' };
      hideHoverTip();
      // Press and hold "lifts" the text so it's clear it can be moved.
      const d0 = drag;
      d0.timer = setTimeout(() => {
        if (drag !== d0 || d0.moved) return;
        d0.armed = true;
        liftText(p, d0);
        navigator.vibrate?.(15);
        toast('Now drag to move it. Let go to drop.');
      }, 380);
    } else if (tool === 'check') {
      // Tap a detected checkbox to tick or clear it; tap elsewhere to put a mark there.
      drag = { kind: 'checktap', x, y, cbox: e.target.closest('.cbox')?.dataset.cbox, target: e.target };
      if (e.pointerType === 'touch') return; // a swipe may scroll instead
    } else if (tool === 'line') {
      const vEl = e.target.closest('.vline');
      const start = toPdf(p, x, y);
      const o = { id: uid(), type: 'line', x1: start[0], y1: start[1], x2: start[0], y2: start[1], ...currentLineStyle() };
      drag = { kind: 'line', o, before: snapshot(), start: [x, y], vline: vEl ? p.vlines[+vEl.dataset.vline] : null, added: false };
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
    if (drag.kind === 'texttap' || drag.kind === 'checktap') { if (Math.hypot(x - drag.x, y - drag.y) > 10) drag = null; return; }
    const o = drag.o;
    if (drag.kind === 'draw') {
      if (Math.hypot(x - drag.last[0], y - drag.last[1]) < 1.5) return;
      drag.last = [x, y];
      o.points.push(toPdf(p, x, y));
      drawOverlay(p);
    } else if (drag.kind === 'textpick') {
      if (!drag.moved) {
        const dist = Math.hypot(x - drag.start[0], y - drag.start[1]);
        // On touch screens, text moves only after a long press, so a casual swipe doesn't move it.
        if (drag.touch && !drag.armed) { if (dist > 10) { clearTimeout(drag.timer); drag.cancelled = true; } return; }
        if (dist < 4) return;
        drag.moved = true;
        clearTimeout(drag.timer);
        liftText(p, drag);
      }
      const [ax, ay] = toPdf(p, ...drag.start);
      const [bx, by] = toPdf(p, x, y);
      moveObject(drag.o, drag.orig, bx - ax, by - ay);
      drawOverlay(p);
    } else if (drag.kind === 'line') {
      if (!drag.added) {
        if (Math.hypot(x - drag.start[0], y - drag.start[1]) < 4) return;
        drag.added = true;
        p.objects.push(o);
      }
      const [qx, qy] = snapAngle(drag.start[0], drag.start[1], x, y, e.shiftKey);
      [o.x2, o.y2] = toPdf(p, qx, qy);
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
      if (o.type === 'line') {
        const [sx, sy] = toScreen(p, drag.handle === 'p1' ? o.x2 : o.x1, drag.handle === 'p1' ? o.y2 : o.y1);
        const [qx, qy] = snapAngle(sx, sy, x, y, e.shiftKey);
        const [px, py] = toPdf(p, qx, qy);
        if (drag.handle === 'p1') { o.x1 = px; o.y1 = py; } else { o.x2 = px; o.y2 = py; }
      } else resizeObject(p, o, drag.orig, x, y);
      drawOverlay(p);
    }
  });

  const end = (e) => {
    if (!drag) return;
    const d = drag;
    drag = null;
    if (svg.hasPointerCapture(e.pointerId)) svg.releasePointerCapture(e.pointerId);
    if (d.kind === 'texttap') { if (e.type === 'pointerup') openTextEditor(p, d.o ? 0 : d.x, d.o ? 0 : d.y, d.o || null); return; }
    if (d.kind === 'checktap') {
      if (e.type !== 'pointerup') return;
      if (d.cbox != null && p.checkboxes?.[+d.cbox]) { toggleCheckbox(p, p.checkboxes[+d.cbox]); return; }
      // No checkbox here: tapping our own mark removes it; otherwise add a mark where tapped.
      const hit = d.target?.closest?.('.obj-check');
      const own = hit && p.objects.find((q) => q.id === hit.dataset.id);
      if (own) { const before = snapshot(); p.objects = p.objects.filter((q) => q !== own); commit(before); drawOverlay(p); return; }
      const s = 11 / state.zoom;
      const [px, py] = toPdf(p, d.x, d.y);
      toggleCheckbox(p, { x1: px - s / 2, y1: py - s / 2, x2: px + s / 2, y2: py + s / 2, marked: false });
      return;
    }
    // The browser took over the touch to scroll: don't treat it as a tap.
    if (e.type === 'pointercancel' && d.kind === 'textpick' && !d.armed) { clearTimeout(d.timer); return; }
    if (d.kind === 'textpick') {
      clearTimeout(d.timer);
      state.dragId = null;
      hoverDrag = false;
      els.viewer.classList.remove('is-dragging');
      if (d.cancelled) return;
      if (!d.moved) {
        if (d.armed) {
          // Held but not moved: keep it selected so arrow keys / Move buttons can nudge it.
          if (d.added) p.objects = p.objects.filter((q) => q !== d.o);
          if (!d.added && d.o) select(p, d.o.id); else drawOverlay(p);
          return;
        }
        if (d.o) openTextEditor(p, 0, 0, d.o);
        else editLine(p, d.l);
        return;
      }
      commit(d.before);
      select(p, d.o.id);
      return;
    }
    if (d.kind === 'line' && !d.added) {
      // A click (no drag) on a line in the document copies its style.
      if (d.vline) pickLineStyle(d.vline);
      return;
    }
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

  svg.addEventListener('pointerover', (e) => {
    if (e.pointerType === 'touch') return;
    const el = e.target.closest('.textline, .obj-text:not(.editing)');
    if (el) showHoverTip(el, p); else hideHoverTip();
  });
  svg.addEventListener('pointerleave', hideHoverTip);
}

let lastTap = { id: null, t: 0 };

// Snap to horizontal / vertical when close (or always with Shift: 45° steps).
function snapAngle(x0, y0, x, y, force) {
  const dx = x - x0, dy = y - y0;
  const len = Math.hypot(dx, dy);
  const ang = Math.atan2(dy, dx);
  const step = force ? Math.PI / 4 : Math.PI / 2;
  const snapped = Math.round(ang / step) * step;
  if (force || Math.abs(ang - snapped) < (4 * Math.PI) / 180) return [x0 + len * Math.cos(snapped), y0 + len * Math.sin(snapped)];
  return [x, y];
}

// Line settings from the toolbar.
function currentLineStyle() {
  const w = clamp(+els.strokeWidth.value || 1, 0.25, 50);
  const color = els.color.value;
  if (state.lineStyle === 'doc' && state.docLineStyle) {
    const d = state.docLineStyle;
    return { color, width: w, dash: d.dash ? d.dash.map((v) => (v * w) / d.width) : null, phase: 0, cap: d.cap };
  }
  return { color, width: w, phase: 0, ...lineDash(state.lineStyle, w) };
}

// Dash pattern (in points) for each built-in line type at width w.
function lineDash(style, w) {
  switch (style) {
    case 'dashed': return { dash: [Math.max(3, w * 3), Math.max(2, w * 2)], cap: 'butt' };
    case 'dotted': return { dash: [0, Math.max(2, w * 2)], cap: 'round' };
    case 'longdash': return { dash: [Math.max(8, w * 6), Math.max(4, w * 3)], cap: 'butt' };
    case 'dashdot': return { dash: [Math.max(6, w * 5), Math.max(2.5, w * 2), 0, Math.max(2.5, w * 2)], cap: 'round' };
    default: return { dash: null, cap: 'butt' };
  }
}

// Copy the style of a line found in the document into the toolbar.
function pickLineStyle(l) {
  state.docLineStyle = { dash: l.dash, cap: l.cap, width: l.width };
  state.lineStyle = 'doc';
  els.docStyleOpt.hidden = false;
  els.docStyleOpt.textContent = 'Document: ' + describeLine(l);
  els.lineStyle.value = 'doc';
  els.strokeWidth.value = +l.width.toFixed(2);
  els.color.value = l.color;
  els.lmDoc.hidden = false;
  els.lmDoc.querySelector('span').textContent = 'From your PDF: ' + describeLine(l);
  syncLineMenu();
  toast('Line style copied: ' + describeLine(l) + '. Now drag to draw.');
}

// ---------- Line dropdown ----------
function openLineMenu() {
  syncLineMenu();
  const m = els.lineMenu;
  m.hidden = false;
  const r = els.lineBtn.getBoundingClientRect();
  m.style.top = r.bottom + 8 + 'px';
  m.style.left = clamp(r.left, 8, window.innerWidth - m.offsetWidth - 8) + 'px';
  m.style.setProperty('--caret-x', clamp(r.left + r.width / 2 - m.offsetLeft, 16, m.offsetWidth - 16) + 'px');
  els.lineBtn.setAttribute('aria-expanded', 'true');
  m.querySelector('[aria-checked="true"]')?.focus({ preventScroll: true });
}
function closeLineMenu() {
  if (els.lineMenu.hidden) return;
  els.lineMenu.hidden = true;
  els.lineBtn.setAttribute('aria-expanded', 'false');
}

// Reflect the current line settings in the dropdown and draw the previews.
function syncLineMenu() {
  const w = clamp(+els.strokeWidth.value || 1, 0.25, 50);
  const color = els.color.value;
  els.lmStyles.querySelectorAll('button').forEach((b) => {
    const on = b.dataset.style === state.lineStyle;
    b.setAttribute('aria-checked', String(on));
    b.tabIndex = on ? 0 : -1;
    const { dash, cap } = b.dataset.style === 'doc' && state.docLineStyle
      ? { dash: state.docLineStyle.dash && state.docLineStyle.dash.map((v) => (v * 2.5) / state.docLineStyle.width), cap: state.docLineStyle.cap }
      : lineDash(b.dataset.style, 2.5);
    styleLine(b.querySelector('line'), 2.5, dash, cap, 'currentColor');
  });
  const prev = currentLineStyle();
  const pw = Math.min(prev.width * 1.6, 18);
  styleLine(els.lmPreview, pw, prev.dash && prev.dash.map((v) => (v * pw) / prev.width), prev.cap, color);
  els.lmWidth.value = Math.min(w, 10);
  els.lmWidthNum.value = +w.toFixed(2);
  els.lmChips.querySelectorAll('button').forEach((b) => b.classList.toggle('on', +b.dataset.w === w));
  els.lmColors.querySelectorAll('button').forEach((b) => b.classList.toggle('on', b.dataset.c === color.toLowerCase()));
  els.lmColor.value = color;
}
function styleLine(el, width, dash, cap, color) {
  el.setAttribute('stroke', color);
  el.setAttribute('stroke-width', width);
  el.setAttribute('stroke-linecap', cap || 'butt');
  if (dash && dash.length) el.setAttribute('stroke-dasharray', dash.map((d) => Math.max(d, 0.001)).join(' '));
  else el.removeAttribute('stroke-dasharray');
}

// A change made in the dropdown: update the toolbar, the selected line (if any) and the previews.
function setLineOption(kind, value) {
  if (kind === 'style') { state.lineStyle = value; els.lineStyle.value = value; applyPropToSelected('lineStyle'); }
  if (kind === 'width') { els.strokeWidth.value = +clamp(+value || 1, 0.25, 50).toFixed(2); applyPropToSelected('strokeWidth'); }
  if (kind === 'color') { els.color.value = value; applyPropToSelected('color'); }
  syncLineMenu();
}

// Turn the pressed text into a movable item and show it "lifted" with a shadow.
function liftText(p, d) {
  if (!d.o) { d.o = lineToObject(p, d.l); p.objects.push(d.o); d.added = true; }
  if (!d.orig) d.orig = JSON.parse(JSON.stringify(d.o));
  state.dragId = d.o.id;
  hoverDrag = true;
  els.viewer.classList.add('is-dragging');
  state.selected = null;
  drawOverlay(p);
}

function moveObject(o, orig, dx, dy) {
  if (o.type === 'rect' || o.type === 'image' || o.type === 'line' || o.type === 'check') {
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

// ---------- Text editing (popup editor) ----------
// `target` is an existing text object being edited (or null for new text).
// `draft` holds the values being edited and is drawn live on the page; it is copied onto
// the page only when applied, so Cancel or Undo never sees half-finished changes.
const FONT_LABEL = { Helvetica: 'Helvetica / Arial', TimesRoman: 'Times Roman', Courier: 'Courier' };
const STANDARD_14 = /^(times-(roman|bold|italic|bolditalic)|helvetica(-(bold|oblique|boldoblique))?|courier(-(bold|oblique|boldoblique))?)$/i;

const splitFont = (key) => {
  const base = key.startsWith('Times') ? 'TimesRoman' : key.startsWith('Courier') ? 'Courier' : 'Helvetica';
  return { base, bold: /Bold/.test(key), italic: /Italic|Oblique/.test(key) };
};
const joinFont = (base, bold, italic) => base + (base === 'TimesRoman'
  ? (bold && italic ? 'BoldItalic' : bold ? 'Bold' : italic ? 'Italic' : '')
  : (bold && italic ? 'BoldOblique' : bold ? 'Bold' : italic ? 'Oblique' : ''));

function openTextEditor(p, x, y, target, preset = null) {
  closeTextEditor(false);
  hideHoverTip();
  els.toast.classList.remove('show');
  let draft;
  if (target) draft = JSON.parse(JSON.stringify(target));
  else if (preset) draft = preset;
  else {
    const size = clamp(+els.fontSize.value || 16, 4, 200);
    const [px, py] = toPdf(p, x, y + size * state.zoom * ASCENT);
    draft = { id: uid(), type: 'text', text: '', color: els.color.value, font: els.font.value,
      size, rot: viewRotation(p), x: px, y: py };
  }
  const mode = target ? (target.cover ? 'line' : 'object') : preset ? 'line' : 'new';
  textEditor = { p, draft, target, mode, startText: draft.text };
  if (target) state.selected = null;
  fillPopover();
  setupTyping(p, draft);
  syncPropsFrom(draft);
  drawOverlay(p);
  els.pop.hidden = false;
  positionPopover();
  const ta = els.popText;
  fitTextBox();
  positionPopover();
  ta.focus();
  ta.select();
}

// Fill the popup's fields from the draft.
function fillPopover() {
  const { draft, mode } = textEditor;
  els.popTitle.textContent = mode === 'new' ? 'Add Text' : mode === 'line' ? 'Edit PDF Text' : 'Edit Text';
  els.popText.value = draft.text;
  els.popText.placeholder = mode === 'new' ? 'Type your text…' : '';
  const f = splitFont(draft.font);
  els.popFamily.value = f.base;
  els.popBold.classList.toggle('on', f.bold);
  els.popItalic.classList.toggle('on', f.italic);
  els.popSize.value = +draft.size.toFixed(1);
  els.popColor.value = draft.color;
  els.popRemove.hidden = !textEditor.target;
  els.popRemove.textContent = textEditor.target?.cover ? 'Revert to original' : 'Delete';

  const warn = !draft.lossy ? ''
    : indic.LEGACY_FONT.test(draft.detectedName || '')
      ? `This PDF uses ${draft.detectedName}, an older typing font. Its letters can’t be read back from the PDF, so please type the line again (your keyboard or English letters both work).`
      : 'Some letters in this line couldn’t be read from the PDF. Please check the text below before you apply.';
  els.popWarn.textContent = warn;
  els.popWarn.hidden = !warn;
  updateMapping();
}

// The font card: what was found in the PDF, and what the edit will be saved with.
function updateMapping() {
  const { draft } = textEditor;
  const f = splitFont(draft.font);
  const key = indic.fontScript(draft.text);
  const name = draft.detectedName;
  if (name) els.popDetected.textContent = `Detected: ${name} (${+draft.detectedSize.toFixed(1)}pt)`;
  if (key) {
    const s = indic.SCRIPTS[key];
    const fontName = indic.detectScript(draft.text) ? s.font : 'Noto Sans';
    const exact = !!name && name.replace(/[\s_-]/g, '').toLowerCase().includes(s.font.replace(/ /g, '').toLowerCase());
    if (!name) els.popDetected.textContent = indic.detectScript(draft.text) ? `Typing in ${s.script}` : 'Text with ₹ sign';
    els.popBadge.textContent = exact ? 'Exact font' : name ? 'Closest match' : 'Auto font';
    els.popBadge.className = 'badge ' + (exact ? 'exact' : 'close');
    els.popBadge.title = exact
      ? `This PDF uses ${s.font}, so your edit will match exactly.`
      : indic.detectScript(draft.text) ? `Your edit uses ${s.font}, a free font made for ${s.script} letters, which joins vowel signs and conjuncts correctly.` : 'The built-in PDF fonts have no ₹ sign, so this text uses Noto Sans.';
    els.popMapped.textContent = `Mapped to: ${fontName} • Weight: ${f.bold ? 'Bold' : 'Regular'}`;
    const lang = indic.languageOf(draft.text);
    els.popLang.textContent = lang ? `Language: ${lang}` : '';
  } else if (name) {
    const exact = STANDARD_14.test(name.replace(/[\s,]/g, '-').replace(/MT$|PS$/, ''));
    els.popBadge.textContent = exact ? 'Exact standard font' : 'Closest match';
    els.popBadge.className = 'badge ' + (exact ? 'exact' : 'close');
    els.popBadge.title = exact
      ? 'This PDF uses one of the built-in PDF fonts, so your edit will match exactly.'
      : 'The original font isn’t available for new letters, so the closest built-in font is used.';
    els.popMapped.textContent = `Mapped to: ${FONT_LABEL[f.base]} • Weight: ${f.bold ? 'Bold' : 'Regular'} • Style: ${f.italic ? 'Italic' : 'Normal'}`;
  }
  els.popLang.hidden = !els.popLang.textContent || !key;
  els.popFontCard.hidden = !name && !key && els.popWarn.hidden;
  // Indian-script text always uses its matching font, and has no italic.
  let auto = els.popFamily.querySelector('option[value="auto"]');
  if (!auto) { auto = new Option('', 'auto'); auto.hidden = true; els.popFamily.append(auto); }
  auto.textContent = key ? 'Noto Sans (auto)' : '';
  els.popFamily.value = key ? 'auto' : f.base;
  els.popFamily.disabled = !!key;
  els.popItalic.disabled = !!key;
  els.popFamily.title = key ? 'Picked automatically to fit these letters' : 'Font';
}

// Place the popup below the text (or above it when there's no room), with a little pointer.
function positionPopover() {
  if (!textEditor) return;
  const { p, draft } = textEditor;
  const shown = displayDraft(p, draft);
  const b = objectScreenBox(p, shown);
  const r = p.svg.getBoundingClientRect();
  const anchor = { left: r.left + b.x, top: r.top + b.y, bottom: r.top + b.y + b.h, width: b.w };
  const pop = els.pop;
  const pw = pop.offsetWidth, ph = pop.offsetHeight;
  const gap = 12;
  const below = anchor.bottom + gap + ph < window.innerHeight - 8 || anchor.top - gap - ph < 70;
  const top = below ? anchor.bottom + gap : anchor.top - gap - ph;
  const left = clamp(anchor.left - 16, 8, window.innerWidth - pw - 8);
  pop.style.top = top + 'px';
  pop.style.left = left + 'px';
  pop.classList.toggle('above', !below);
  pop.style.setProperty('--caret-x', clamp(anchor.left + Math.min(anchor.width, 60) / 2 - left, 18, pw - 18) + 'px');
}

// What the draft looks like on the page right now: right-aligned numbers keep their right edge.
function displayDraft(p, draft) {
  const { target } = textEditor || {};
  if (draft.anchor !== 'right' || draft.lineKey == null) return draft;
  const oldWidth = target ? textWidth(target) : lineWidth(p, draft.lineKey);
  const delta = textWidth(draft) - oldWidth;
  const a = (draft.rot * Math.PI) / 180;
  return { ...draft, x: draft.x - delta * Math.cos(a), y: draft.y - delta * Math.sin(a) };
}

function onDraftChange() {
  if (!textEditor) return;
  drawOverlay(textEditor.p);
  positionPopover();
}

function closeTextEditor(cancel) {
  if (!textEditor) return;
  if (!cancel && typing.cands.length) commitWord(typing.cands[0]); // Apply takes the suggested word
  typing.cands = [];
  const { p, draft, target } = textEditor;
  textEditor = null;
  els.pop.hidden = true;
  const text = draft.text.replace(/\s+$/, '');
  if (cancel) { if (target) state.selected = { page: p, id: target.id }; drawOverlay(p); updateButtons(); return; }

  const before = snapshot();
  if (!text && !draft.cover) {
    if (target) { p.objects = p.objects.filter((q) => q !== target); commit(before); }
    drawOverlay(p);
    return;
  }
  const unchanged = target
    ? JSON.stringify({ ...draft, text }) === JSON.stringify(target)
    : draft.cover && text === draft.original && draft.font === draft.detectedFont &&
      draft.size === draft.detectedSize && draft.color === draft.detectedColor;
  if (unchanged) { if (target) state.selected = { page: p, id: target.id }; drawOverlay(p); updateButtons(); return; }

  draft.text = text;
  // If the text got wider or narrower, keep numbers right-aligned, or slide the rest of the line along.
  if (draft.lineKey != null) {
    const oldWidth = target ? textWidth(target) : lineWidth(p, draft.lineKey);
    const delta = textWidth(draft) - oldWidth;
    if (Math.abs(delta) > 0.3) {
      if (draft.anchor === 'right') Object.assign(draft, displayDraft(p, draft));
      else shiftFollowers(p, draft.lineKey, delta);
    }
  }
  if (target) Object.assign(target, draft);
  else p.objects.push(draft);
  commit(before);
  select(p, draft.id);
}

function removeEditedText() {
  if (!textEditor?.target) return;
  const { p, target } = textEditor;
  textEditor = null;
  els.pop.hidden = true;
  const before = snapshot();
  p.objects = p.objects.filter((q) => q !== target);
  state.selected = null;
  drawOverlay(p);
  commit(before);
  toast(target.cover ? 'Restored the original text.' : 'Text deleted.');
}

// Width of a text object's longest line, in PDF points, using the same font metrics
// pdf-lib uses when saving (falls back to the browser's measurement).
function textWidth(o) {
  const lines = o.text.split('\n');
  const key = indic.fontScript(o.text);
  if (key) {
    const bold = /Bold/.test(o.font);
    const ws = lines.map((l) => indic.lineWidth(l, key, bold, o.size));
    if (ws.every((w) => w != null)) return Math.max(...ws);
    indic.prepare([key]).then(redrawAll, () => {});
    return measureText(o) / state.zoom;
  }
  const f = stdFonts[o.font];
  if (f) {
    try { return Math.max(...lines.map((l) => f.widthOfTextAtSize(l, o.size))); } catch { /* unsupported char */ }
  }
  return measureText(o) / state.zoom;
}

const lineWidth = (p, key) => { const l = p.lines.find((q) => q.key === key); return l ? l.end - l.start : 0; };

// Text runs that continue on the same line to the right of `key` (e.g. ", Chennai" after a bold name).
function followers(p, key) {
  const l = p.lines.find((q) => q.key === key);
  if (!l) return [];
  const same = p.lines
    .filter((q) => q !== l && q.rot === l.rot && Math.abs(q.perp - l.perp) < l.size * 0.3 && q.start >= l.end - l.size * 0.3)
    .sort((a, b) => a.start - b.start);
  const out = [];
  let end = l.end;
  for (const q of same) {
    if (q.start - end > Math.max(l.size, q.size) * 1.5) break;
    out.push(q);
    end = q.end;
  }
  return out;
}

function shiftFollowers(p, key, delta) {
  for (const q of followers(p, key)) {
    const dx = delta * q.u[0], dy = delta * q.u[1];
    const existing = p.objects.find((o) => o.lineKey === q.key);
    if (existing) { existing.x += dx; existing.y += dy; continue; }
    const o = lineToObject(p, q);
    o.x += dx; o.y += dy;
    p.objects.push(o);
  }
}

// Toolbar changes while the popup is open apply to the text being edited.
function applyPropToEditor(prop) {
  const d = textEditor.draft;
  if (prop === 'color') d.color = els.color.value;
  if (prop === 'font') d.font = els.font.value;
  if (prop === 'fontSize') d.size = clamp(+els.fontSize.value || 16, 4, 200);
  fillPopover();
  onDraftChange();
}

// ---------- Hover hints ----------
// A small label over text in Edit text mode, so people know they can click or drag it.
function showHoverTip(el, p) {
  if (textEditor || state.tool !== 'edittext' || hoverDrag) return;
  let name = '', size = 0;
  if (el.classList.contains('textline')) {
    const l = p.lines?.find((q) => q.key === +el.dataset.line);
    if (!l) return;
    name = detectFont(p, l).name; size = l.size;
    const lang = indic.languageOf(l.str, l.script);
    if (lang) name += ` • ${lang}`;
  } else {
    const o = p.objects.find((q) => q.id === el.dataset.id);
    if (!o) return;
    name = o.detectedName || FONT_LABEL[splitFont(o.font).base]; size = o.size;
  }
  els.tipFont.textContent = `${name} • ${+size.toFixed(1)}pt`;
  const r = el.getBoundingClientRect();
  const tip = els.tip;
  tip.hidden = false;
  const left = clamp(r.left, 8, window.innerWidth - tip.offsetWidth - 8);
  const top = r.top - tip.offsetHeight - 8;
  tip.style.left = left + 'px';
  tip.style.top = (top < 64 ? r.bottom + 8 : top) + 'px';
}
function hideHoverTip() { els.tip.hidden = true; }
let hoverDrag = false;

// ---------- Existing text in the PDF ----------
// Reads the page's text with pdf.js and groups it into lines that can be clicked and edited.
// The original PDF opened with pdf-lib, for reading things pdf.js doesn't expose.
let libDoc = null;
function libDocFor(bytes) {
  if (libDoc?.bytes !== bytes) libDoc = { bytes, doc: PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false }) };
  return libDoc.doc;
}

async function loadLines(p) {
  if (p.lines || p.linesLoading) return;
  p.linesLoading = true;
  try {
    const [tc, ops] = await Promise.all([p.pdfPage.getTextContent({ includeMarkedContent: true }), p.pdfPage.getOperatorList().catch(() => null)]);
    p.textStyles = tc.styles;
    p.vlines = ops ? extractVectorLines(ops) : [];
    let items = tc.items.filter((it) => typeof it.str === 'string');
    // Indian-language text is often stored as glyphs plus a hidden label with the real words.
    if (items.some((it) => /[\u0000-\u0008\u000e-\u001f\u0900-\u0d7f]/.test(it.str))) {
      try {
        const doc = await libDocFor(state.bytes);
        items = applyActualText(tc.items, doc.getPage(p.index)) || items;
      } catch (err) { console.warn(err); }
    }
    p.lines = groupLines(items, tc.styles, (it) => blankKind(p, it));
    p.checkboxes = await detectCheckboxes(p, p.vlines.squares || [], items, p.vlines, tc.styles);
    const scripts = new Set(p.lines.map((l) => l.script).filter(Boolean));
    if (scripts.size) {
      for (const k of scripts) { indic.loadScreenFont(k, false); indic.loadScreenFont(k, true); }
      indic.prepare(scripts).catch(() => {});
    }
  } catch (err) {
    console.error(err);
    p.lines = [];
  }
  p.linesLoading = false;
  if (LINE_TOOLS.has(state.tool)) drawOverlay(p);
  if (state.tool === 'check') announceCheckboxes();
}

// ---------- Checkboxes ----------
// Finds checkboxes on a page: form checkbox fields, small squares drawn on the page (outlined,
// a filled frame, or four short lines) and box symbols in the text (☐ ☑ ☒, Wingdings boxes).
// Each one knows whether it's already marked: from the form, the symbol, or ink inside it.
const BOX_EMPTY = /[☐□▢❏❐❑❒◻⬜]/u, BOX_MARKED = /[☑☒⊠]/u;
const WINGDINGS_EMPTY = /[oq\u00a8\uf06f\uf071\uf0a8]/, WINGDINGS_MARKED = /[\u00fe\u00fd\uf0fe\uf0fd]/;
async function detectCheckboxes(p, squares, items, segs, tcStyles) {
  const found = [];
  const add = (b) => {
    const area = (r) => Math.max(0, r.x2 - r.x1) * Math.max(0, r.y2 - r.y1);
    for (const f of found) {
      const ov = { x1: Math.max(f.x1, b.x1), y1: Math.max(f.y1, b.y1), x2: Math.min(f.x2, b.x2), y2: Math.min(f.y2, b.y2) };
      if (area(ov) > 0.4 * Math.min(area(f), area(b))) return; // already have it
    }
    found.push(b);
  };
  // Form checkbox fields.
  try {
    for (const a of await p.pdfPage.getAnnotations()) {
      if (a.subtype !== 'Widget' || a.fieldType !== 'Btn' || !a.checkBox || !a.rect) continue;
      const [x1, y1, x2, y2] = a.rect;
      const on = a.fieldValue != null && a.fieldValue !== 'Off' && (a.exportValue == null || a.fieldValue === a.exportValue);
      add({ x1: Math.min(x1, x2), y1: Math.min(y1, y2), x2: Math.max(x1, x2), y2: Math.max(y1, y2), kind: 'field', field: a.fieldName, marked: on });
    }
  } catch { /* no annotations */ }
  // Squares drawn on the page.
  const isLight = (c) => /^#?([ef][0-9a-f]){3}$/i.test(c || '');
  for (const q of squares) {
    if (q.stroke) { add({ ...q, kind: 'drawn' }); continue; }
    if (isLight(q.color)) continue;
    // A dark square with a lighter square just inside it is a frame.
    const inner = squares.find((r) => r !== q && !r.stroke && isLight(r.color) && r.x1 > q.x1 && r.x2 < q.x2 && r.y1 > q.y1 && r.y2 < q.y2 &&
      r.x1 - q.x1 < 4 && q.x2 - r.x2 < 4);
    if (inner) add({ x1: q.x1, y1: q.y1, x2: q.x2, y2: q.y2, kind: 'drawn' });
  }
  // Four short lines making a square.
  const short = (segs || []).filter((l) => Math.hypot(l.x2 - l.x1, l.y2 - l.y1) <= 30);
  const hs = short.filter((l) => Math.abs(l.y1 - l.y2) < 0.5).map((l) => ({ a: Math.min(l.x1, l.x2), b: Math.max(l.x1, l.x2), y: l.y1 }));
  const vs = short.filter((l) => Math.abs(l.x1 - l.x2) < 0.5).map((l) => ({ a: Math.min(l.y1, l.y2), b: Math.max(l.y1, l.y2), x: l.x1 }));
  if (hs.length < 400) {
    for (let i = 0; i < hs.length; i++) for (let j = i + 1; j < hs.length; j++) {
      const h1 = hs[i], h2 = hs[j];
      const w = h1.b - h1.a, gap = Math.abs(h1.y - h2.y);
      if (w < 4 || Math.abs(h2.a - h1.a) > 1 || Math.abs(h2.b - h1.b) > 1 || gap < w * 0.7 || gap > w * 1.43) continue;
      const lo = Math.min(h1.y, h2.y), hi = Math.max(h1.y, h2.y);
      const side = (x) => vs.some((v) => Math.abs(v.x - x) < 1 && v.a <= lo + 1 && v.b >= hi - 1);
      if (side(h1.a) && side(h1.b)) add({ x1: h1.a, y1: lo, x2: h1.b, y2: hi, kind: 'drawn' });
    }
  }
  // Box symbols in the text.
  for (const it of items) {
    if (!it.transform || !it.str) continue;
    let wing = false;
    try { const f = p.pdfPage.commonObjs.has(it.fontName) && p.pdfPage.commonObjs.get(it.fontName); wing = /wingdings|zapf|dingbat/i.test(f?.name || ''); } catch { /* not loaded */ }
    const chars = [...it.str];
    if (!chars.some((c) => BOX_EMPTY.test(c) || BOX_MARKED.test(c) || (wing && (WINGDINGS_EMPTY.test(c) || WINGDINGS_MARKED.test(c))))) continue;
    const [a, b, , , e, f] = it.transform;
    if (Math.abs(b) > 0.01 * Math.abs(a)) continue; // only upright text
    const size = Math.hypot(it.transform[2], it.transform[3]);
    // Where each letter sits along the line: measure the text, then scale to the PDF's width.
    measureCtx.font = `${size}px ${tcStyles?.[it.fontName]?.fontFamily || 'sans-serif'}`;
    const total = measureCtx.measureText(it.str).width || 1;
    const k = (it.width || total) / total;
    let pos = 0;
    chars.forEach((c) => {
      const adv = measureCtx.measureText(c).width * k;
      const x = e + pos;
      pos += adv;
      const empty = BOX_EMPTY.test(c) || (wing && WINGDINGS_EMPTY.test(c));
      const marked = BOX_MARKED.test(c) || (wing && WINGDINGS_MARKED.test(c));
      if (!empty && !marked) return;
      // Snap to the box's outline on the page image, searching only within this letter.
      const guess = { x1: x, y1: f - size * 0.2, x2: x + adv, y2: f + size * 0.95 };
      const tight = inkBounds(p, guess);
      const ok = tight && (tight.x2 - tight.x1) > size * 0.35 && (tight.x2 - tight.x1) / (tight.y2 - tight.y1) > 0.6 && (tight.x2 - tight.x1) / (tight.y2 - tight.y1) < 1.6;
      const s2 = Math.min(adv, size) * 0.8;
      add({ ...(ok ? tight : { x1: x + (adv - s2) / 2, y1: f, x2: x + (adv + s2) / 2, y2: f + s2 }), kind: 'glyph', marked });
    });
  }
  // Already marked? Look for ink inside the box (forms and symbols already told us).
  for (const b of found) if (b.marked == null) b.marked = inkInside(p, b) > 0.05;
  return found;
}

// The tight box around the ink inside a rectangle on the page image, in PDF coordinates.
function inkBounds(p, r) {
  const c = p.canvas;
  if (!c?.width || !p.viewport) return null;
  const sr = screenRect(p, r);
  const k = c.width / p.viewport.width;
  const x = Math.max(0, Math.floor(sr.x * k)), y = Math.max(0, Math.floor(sr.y * k));
  const W = Math.min(c.width - x, Math.ceil(sr.w * k)), H = Math.min(c.height - y, Math.ceil(sr.h * k));
  if (W < 3 || H < 3) return null;
  let data;
  try { data = c.getContext('2d', { willReadFrequently: true }).getImageData(x, y, W, H).data; } catch { return null; }
  let x0 = W, y0 = H, x1 = -1, y1 = -1;
  for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
    const n = (j * W + i) * 4;
    if (data[n] + data[n + 1] + data[n + 2] < 480 && data[n + 3] > 0) { if (i < x0) x0 = i; if (i > x1) x1 = i; if (j < y0) y0 = j; if (j > y1) y1 = j; }
  }
  if (x1 < 0) return null;
  const [ax, ay] = toPdf(p, (x + x0) / k, (y + y0) / k), [bx, by] = toPdf(p, (x + x1 + 1) / k, (y + y1 + 1) / k);
  return { x1: Math.min(ax, bx), y1: Math.min(ay, by), x2: Math.max(ax, bx), y2: Math.max(ay, by) };
}

// Share of pixels inside a rectangle (inset from its border) that differ from the background.
function inkInside(p, r) {
  const c = p.canvas;
  if (!c?.width || !p.viewport) return 0;
  const inset = Math.min(r.x2 - r.x1, r.y2 - r.y1) * 0.24;
  const s = screenRect(p, { x1: r.x1 + inset, y1: r.y1 + inset, x2: r.x2 - inset, y2: r.y2 - inset });
  const k = c.width / p.viewport.width;
  const x = Math.max(0, Math.floor(s.x * k)), y = Math.max(0, Math.floor(s.y * k));
  const W = Math.min(c.width - x, Math.ceil(s.w * k)), H = Math.min(c.height - y, Math.ceil(s.h * k));
  if (W < 2 || H < 2) return 0;
  let data;
  try { data = c.getContext('2d', { willReadFrequently: true }).getImageData(x, y, W, H).data; } catch { return 0; }
  const counts = new Map();
  let bg = [255, 255, 255], top = 0;
  for (let i = 0; i < data.length; i += 4) {
    const key = (data[i] >> 4) * 256 + (data[i + 1] >> 4) * 16 + (data[i + 2] >> 4);
    const n = (counts.get(key) || 0) + 1; counts.set(key, n);
    if (n > top) { top = n; bg = [data[i], data[i + 1], data[i + 2]]; }
  }
  let ink = 0;
  for (let i = 0; i < data.length; i += 4) {
    if (Math.abs(data[i] - bg[0]) + Math.abs(data[i + 1] - bg[1]) + Math.abs(data[i + 2] - bg[2]) > 150) ink++;
  }
  return ink / (W * H);
}

const boxKey = (b) => [b.x1, b.y1, b.x2, b.y2].map((n) => Math.round(n * 2)).join(',');

// Tap a checkbox: put a mark in an empty one, clear a marked one; tap again to undo that.
function toggleCheckbox(p, b) {
  const before = snapshot();
  const key = boxKey(b);
  const existing = p.objects.find((o) => o.type === 'check' && o.key === key);
  if (existing) p.objects = p.objects.filter((o) => o !== existing);
  else {
    p.objects.push({ id: uid(), type: 'check', key, x1: b.x1, y1: b.y1, x2: b.x2, y2: b.y2,
      mark: b.marked ? 'none' : els.checkMark.value, clear: !!b.marked, field: b.field || null, color: els.color.value });
  }
  commit(before);
  trackTool('check');
  drawOverlay(p);
}

// Whether a checkbox shows a mark right now (after any changes).
function checkboxShowsMark(p, b) {
  const o = p.objects.find((q) => q.type === 'check' && q.key === boxKey(b));
  return o ? o.mark !== 'none' : b.marked;
}

let announced = 0;
function announceCheckboxes() {
  const pages = state.pages.filter((p) => !p.deleted && p.checkboxes);
  const n = pages.reduce((sum, p) => sum + p.checkboxes.length, 0);
  if (n === announced) return;
  announced = n;
  toast(n ? `Found ${n} checkbox${n === 1 ? '' : 'es'}. Tap one to tick it or clear it.` : 'No checkboxes found yet. Tap anywhere to add a mark.');
}

// ---------- Lines already drawn in the PDF ----------
// Walks the page's drawing operations and collects straight stroked segments with their
// width, colour and dash pattern, plus thin filled rectangles (often used for table rules).
const mulM = (m, n) => [
  m[0] * n[0] + m[2] * n[1], m[1] * n[0] + m[3] * n[1],
  m[0] * n[2] + m[2] * n[3], m[1] * n[2] + m[3] * n[3],
  m[0] * n[4] + m[2] * n[5] + m[4], m[1] * n[4] + m[3] * n[5] + m[5]];
const applyM = (m, x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];

function extractVectorLines(ops) {
  const OPS = pdfjsLib.OPS;
  const STROKES = new Set([OPS.stroke, OPS.closeStroke, OPS.fillStroke, OPS.eoFillStroke, OPS.closeFillStroke, OPS.closeEOFillStroke]);
  const FILLS = new Set([OPS.fill, OPS.eoFill]);
  const capName = (c) => (c === 1 ? 'round' : c === 2 ? 'square' : 'butt');
  let st = { m: [1, 0, 0, 1, 0, 0], lw: 1, dash: [], phase: 0, cap: 0, stroke: '#000000', fill: '#000000' };
  const stack = [];
  const out = [];
  out.squares = []; // small squares, possible checkboxes
  let inAnnot = 0;
  const { fnArray, argsArray } = ops;
  for (let i = 0; i < fnArray.length && out.length < 4000; i++) {
    const fn = fnArray[i], args = argsArray[i];
    switch (fn) {
      // Form fields and other annotations are drawn separately (and checkboxes among them are
      // found from the form itself), so skip their drawings.
      case OPS.beginAnnotation: inAnnot++; break;
      case OPS.endAnnotation: inAnnot = Math.max(0, inAnnot - 1); break;
      case OPS.save: stack.push({ ...st }); break;
      case OPS.restore: if (stack.length) st = stack.pop(); break;
      case OPS.transform: st.m = mulM(st.m, args); break;
      case OPS.paintFormXObjectBegin: stack.push({ ...st }); if (args?.[0]) st.m = mulM(st.m, args[0]); break;
      case OPS.paintFormXObjectEnd: if (stack.length) st = stack.pop(); break;
      case OPS.setLineWidth: st.lw = args[0]; break;
      case OPS.setLineCap: st.cap = args[0]; break;
      case OPS.setDash: st.dash = [...(args[0] || [])]; st.phase = args[1] || 0; break;
      case OPS.setStrokeRGBColor: if (typeof args[0] === 'string') st.stroke = args[0]; break;
      case OPS.setFillRGBColor: if (typeof args[0] === 'string') st.fill = args[0]; break;
      case OPS.setGState:
        for (const [k, v] of args[0] || []) {
          if (k === 'LW') st.lw = v;
          if (k === 'LC') st.cap = v;
          if (k === 'D') { st.dash = [...(v[0] || [])]; st.phase = v[1] || 0; }
        }
        break;
      case OPS.constructPath: {
        if (inAnnot) break;
        const [op, [buf]] = args;
        if (!buf) break;
        const isStroke = STROKES.has(op), isFill = FILLS.has(op);
        if (!isStroke && !isFill) break;
        const scale = Math.sqrt(Math.abs(st.m[0] * st.m[3] - st.m[1] * st.m[2])) || 1;
        for (const sub of splitSubpaths(buf)) {
          if (sub.curved) continue;
          const pts = sub.pts.map(([x, y]) => applyM(st.m, x, y));
          // A small axis-aligned square: maybe a checkbox (outlined, or a filled frame).
          if (pts.length >= 4 && pts.length <= 5 && out.squares.length < 2000) {
            const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]);
            const w = Math.max(...xs) - Math.min(...xs), h = Math.max(...ys) - Math.min(...ys);
            const axis = pts.every((q, k) => { const r = pts[(k + 1) % pts.length]; return Math.abs(q[0] - r[0]) < 0.05 || Math.abs(q[1] - r[1]) < 0.05; });
            if (axis && w >= 4 && h >= 4 && w <= 30 && h <= 30 && w / h > 0.7 && w / h < 1.43) {
              out.squares.push({ x1: Math.min(...xs), y1: Math.min(...ys), x2: Math.max(...xs), y2: Math.max(...ys),
                stroke: isStroke, color: isStroke ? st.stroke : st.fill });
            }
          }
          if (isStroke) {
            const width = Math.max(st.lw * scale, 0.5);
            const segs = [];
            for (let k = 1; k < pts.length; k++) segs.push([pts[k - 1], pts[k]]);
            if (sub.closed && pts.length > 2) segs.push([pts[pts.length - 1], pts[0]]);
            for (const [a, b] of segs) {
              if (Math.hypot(b[0] - a[0], b[1] - a[1]) < 2) continue;
              out.push({ x1: a[0], y1: a[1], x2: b[0], y2: b[1], width, color: st.stroke,
                dash: st.dash.length && st.dash.some((d) => d > 0) ? st.dash.map((d) => d * scale) : null,
                phase: st.phase * scale, cap: capName(st.cap) });
            }
          } else if (pts.length >= 4) {
            // A thin axis-aligned filled rectangle drawn as a rule.
            const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]);
            const w = Math.max(...xs) - Math.min(...xs), h = Math.max(...ys) - Math.min(...ys);
            const axis = pts.length <= 5 && pts.every((q, k) => { const r = pts[(k + 1) % pts.length]; return Math.abs(q[0] - r[0]) < 0.01 || Math.abs(q[1] - r[1]) < 0.01; });
            if (!axis) continue;
            const thin = Math.min(w, h), long = Math.max(w, h);
            if (thin > 3 || long < 4 || long < thin * 4) continue;
            const cx = (Math.max(...xs) + Math.min(...xs)) / 2, cy = (Math.max(...ys) + Math.min(...ys)) / 2;
            const seg = w >= h
              ? { x1: Math.min(...xs), y1: cy, x2: Math.max(...xs), y2: cy }
              : { x1: cx, y1: Math.min(...ys), x2: cx, y2: Math.max(...ys) };
            out.push({ ...seg, width: Math.max(thin, 0.25), color: st.fill, dash: null, phase: 0, cap: 'butt' });
          }
        }
        break;
      }
    }
  }
  return out;
}

function splitSubpaths(buf) {
  const subs = [];
  let cur = null;
  for (let i = 0; i < buf.length;) {
    switch (buf[i++]) {
      case 0: cur = { pts: [[buf[i++], buf[i++]]], curved: false, closed: false }; subs.push(cur); break;
      case 1: if (!cur) { cur = { pts: [], curved: false, closed: false }; subs.push(cur); } cur.pts.push([buf[i++], buf[i++]]); break;
      case 2: i += 6; if (cur) cur.curved = true; break;
      case 3: i += 4; if (cur) cur.curved = true; break;
      case 4: if (cur) cur.closed = true; break;
      default: return subs;
    }
  }
  return subs;
}

// Clip a document line to a rectangle (Liang–Barsky), keeping the dash pattern in step.
function clipLine(l, r) {
  const pad = l.width / 2;
  const xmin = Math.min(r.x1, r.x2) - pad, xmax = Math.max(r.x1, r.x2) + pad;
  const ymin = Math.min(r.y1, r.y2) - pad, ymax = Math.max(r.y1, r.y2) + pad;
  const dx = l.x2 - l.x1, dy = l.y2 - l.y1;
  let t0 = 0, t1 = 1;
  for (const [pp, q] of [[-dx, l.x1 - xmin], [dx, xmax - l.x1], [-dy, l.y1 - ymin], [dy, ymax - l.y1]]) {
    if (pp === 0) { if (q < 0) return null; continue; }
    const t = q / pp;
    if (pp < 0) { if (t > t1) return null; if (t > t0) t0 = t; }
    else { if (t < t0) return null; if (t < t1) t1 = t; }
  }
  if (t1 - t0 < 1e-6) return null;
  const len = Math.hypot(dx, dy);
  return { ...l, x1: l.x1 + t0 * dx, y1: l.y1 + t0 * dy, x2: l.x1 + t1 * dx, y2: l.y1 + t1 * dy,
    phase: (l.phase || 0) + t0 * len };
}

function describeLine(l) {
  const kind = !l.dash ? 'solid' : (l.cap === 'round' && l.dash[0] < 0.5 * l.width) || l.dash[0] <= l.width * 1.5 ? 'dotted' : 'dashed';
  return `${kind} · ${+l.width.toFixed(2)}pt`;
}

const INDIC_RE = /[\u0900-\u0d7f]/;

// Some PDFs (e.g. from LibreOffice) give Indian-script letters codes that pdf.js mistakes for
// spaces, sometimes glued to a real space. Look at the page image to tell them apart:
// returns null (can't tell), 'space' (empty), 'letter' (ink right up to the next letter)
// or 'letter+space' (ink, then an empty gap at the end).
function blankKind(p, it) {
  const c = p.canvas;
  if (!c?.width || !p.viewport) return null;
  const [a, b, , , e, f] = it.transform;
  const size = Math.hypot(it.transform[2], it.transform[3]);
  const len = Math.hypot(a, b) || 1;
  const u = [a / len, b / len], v = [-u[1], u[0]];
  const w = it.width || 0;
  if (w <= 0 || !size) return null;
  const k = c.width / p.viewport.width;
  let ctx;
  try { ctx = c.getContext('2d', { willReadFrequently: true }); } catch { return null; }
  // Share of inked pixels between x0..x1 (along the text), at mid-letter height
  // (marks above letters, like the र् in कर्म, can overhang a space).
  const inkShare = (x0, x1) => {
    const pts = [[x0, 0.12 * size], [x1, 0.12 * size], [x0, 0.42 * size], [x1, 0.42 * size]]
      .map(([x, y]) => [e + x * u[0] + y * v[0], f + x * u[1] + y * v[1]]);
    const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]);
    const r = screenRect(p, { x1: Math.min(...xs), y1: Math.min(...ys), x2: Math.max(...xs), y2: Math.max(...ys) });
    const x = Math.max(0, Math.floor(r.x * k)), y = Math.max(0, Math.floor(r.y * k));
    const W = Math.min(c.width - x, Math.ceil(r.w * k)), H = Math.min(c.height - y, Math.ceil(r.h * k));
    if (W < 1 || H < 2) return null;
    let data;
    try { data = ctx.getImageData(x, y, W, H).data; } catch { return null; }
    const bg = [data[0], data[1], data[2]];
    let ink = 0;
    for (let i = 0; i < data.length; i += 4) {
      if (Math.abs(data[i] - bg[0]) + Math.abs(data[i + 1] - bg[1]) + Math.abs(data[i + 2] - bg[2]) > 150) ink++;
    }
    return ink / (W * H);
  };
  const body = inkShare(0.3 * w, 0.7 * w);
  if (body == null) return null;
  const tail = w >= 0.35 * size ? inkShare(w - 0.2 * size, w - 0.04 * size) : null;
  if (body < 0.06) return tail != null && tail > 0.3 ? 'letter' : 'space'; // empty middle, letter at the end
  if (w < 0.35 * size) return 'letter';
  return tail != null && tail < 0.02 ? 'letter+space' : 'letter';
}

function groupLines(items, styles, kindOfBlank = () => null) {
  const lines = [];
  let cur = null;
  for (const it of items) {
    if (!it.str || !it.transform) { if (it.hasEOL) cur = null; continue; }
    const [a, b, c, d, e, f] = it.transform;
    const angle = Math.atan2(b, a);
    const deg = mod360(Math.round((angle * 180) / Math.PI));
    const size = Math.hypot(c, d);
    if (size < 1 || deg % 90 !== 0) { cur = null; continue; } // skip tiny or slanted text
    const u = [Math.cos(angle), Math.sin(angle)];
    const v = [-u[1], u[0]];
    const along = e * u[0] + f * u[1];
    const perp = e * v[0] + f * v[1];
    const width = it.width || 0;

    // Whitespace-only items can span big gaps (e.g. between table columns); never let them join runs.
    if (!it.str.trim()) {
      // A "blank" with ink inside Indian-script text is really a letter: keep the word together.
      const kind = cur && INDIC_RE.test(cur.str) ? kindOfBlank(it) : null;
      if (kind === 'letter') cur.end = Math.max(cur.end, along + width);
      else if (kind === 'letter+space') { cur.end = Math.max(cur.end, along + width); cur.forceSpace = true; }
      else if (cur) cur.pendingSpace = true;
      if (it.hasEOL) cur = null;
      continue;
    }
    // Indian-script text is often split across several copies of one font, so join those too.
    const indicPair = cur && ((INDIC_RE.test(cur.str) && !/[A-Za-z]/.test(it.str)) || (INDIC_RE.test(it.str) && !/[A-Za-z]/.test(cur.str)));
    if (cur && (cur.fontName === it.fontName || indicPair) && cur.rot === deg && Math.abs(cur.size - size) < 0.6 &&
        Math.abs(cur.perp - perp) < size * 0.3) {
      const gap = along - cur.end;
      if (gap > -size * 0.5 && gap < size * 1.2) {
        if ((indicPair ? gap > size * 0.3 || cur.forceSpace || (cur.pendingSpace && gap > size * 0.18) : gap > size * 0.15 || cur.pendingSpace) && !cur.str.endsWith(' ') && !it.str.startsWith(' ')) cur.str += ' ';
        cur.pendingSpace = false;
        cur.forceSpace = false;
        cur.str += it.str;
        cur.end = Math.max(cur.end, along + width);
        if (it.hasEOL) cur = null;
        continue;
      }
    }
    const st = styles[it.fontName] || {};
    cur = {
      key: lines.length, str: it.str, x: e, y: f, rot: deg, size, perp, start: along, end: along + width,
      fontName: it.fontName,
      ascent: clamp(st.ascent || 0.9, 0.6, 1.1), descent: clamp(st.descent || -0.22, -0.4, -0.05),
      family: st.fontFamily || 'sans-serif', u, v,
    };
    lines.push(cur);
    if (it.hasEOL) cur = null;
  }
  for (const l of lines) {
    // Letters the PDF has no Unicode for come out as \0 or private-use characters.
    if (/[\u0000-\u0008\u000e-\u001f\ufffd\ue000-\uf8ff]/.test(l.str)) { l.lossy = true; l.str = l.str.replace(/[\u0000-\u001f\ufffd\ue000-\uf8ff]/g, ''); }
    l.str = indic.cleanText(l.str);
    l.script = indic.detectScript(l.str);
  }
  return lines.filter((l) => l.str.trim());
}

// The line's box in PDF space, slightly padded.
function lineRect(l) {
  const pad = l.size * 0.06;
  const w = l.end - l.start;
  const lo = l.descent * l.size - pad, hi = l.ascent * l.size + pad;
  const pts = [[-pad, lo], [w + pad, lo], [-pad, hi], [w + pad, hi]]
    .map(([a, b]) => [l.x + a * l.u[0] + b * l.v[0], l.y + a * l.u[1] + b * l.v[1]]);
  const xs = pts.map((q) => q[0]), ys = pts.map((q) => q[1]);
  return { x1: Math.min(...xs), y1: Math.min(...ys), x2: Math.max(...xs), y2: Math.max(...ys) };
}

// Work out the closest built-in font from the PDF font's name and flags.
function detectFont(p, l) {
  let name = '', bold = false, italic = false;
  try {
    if (p.pdfPage.commonObjs.has(l.fontName)) {
      const f = p.pdfPage.commonObjs.get(l.fontName);
      name = f.name || f.fallbackName || '';
      bold = !!(f.bold || f.black);
      italic = !!f.italic;
    }
  } catch { /* font not loaded yet */ }
  const clean = name.replace(/^[A-Z]{6}\+/, ''); // drop the subset prefix, e.g. "ABCDEF+"
  const n = clean.toLowerCase();
  if (/bold|black|heavy|semibold|demi|,b$/.test(n)) bold = true;
  if (/italic|oblique|,i$/.test(n)) italic = true;
  let base = 'Helvetica';
  if (/courier|mono|consol|menlo|typewriter/.test(n) || l.family === 'monospace') base = 'Courier';
  else if (/times|serif|georgia|garamond|cambria|book|minion|palatino|roman|baskerville|century/.test(n.replace('sans', '')) ||
           (!n && l.family === 'serif')) base = 'TimesRoman';
  if (/sans/.test(n)) base = 'Helvetica';
  const suffix = base === 'TimesRoman'
    ? (bold && italic ? 'BoldItalic' : bold ? 'Bold' : italic ? 'Italic' : '')
    : (bold && italic ? 'BoldOblique' : bold ? 'Bold' : italic ? 'Oblique' : '');
  return { font: base + suffix, name: clean || l.family };
}

// Sample the rendered page: the background is the most common colour around the
// edge of the box, the text colour is the pixel inside it that differs most from that.
function detectColors(p, rect) {
  const fallback = { text: '#000000', bg: '#ffffff' };
  const c = p.canvas;
  if (!c.width) return fallback;
  const k = c.width / p.viewport.width;
  const r = screenRect(p, rect);
  const x = Math.max(0, Math.floor(r.x * k)), y = Math.max(0, Math.floor(r.y * k));
  const w = Math.min(c.width - x, Math.ceil(r.w * k)), h = Math.min(c.height - y, Math.ceil(r.h * k));
  if (w < 2 || h < 2) return fallback;
  let data;
  try { data = c.getContext('2d', { willReadFrequently: true }).getImageData(x, y, w, h).data; } catch { return fallback; }
  const px = (i, j) => { const o = (j * w + i) * 4; return [data[o], data[o + 1], data[o + 2]]; };
  const counts = new Map();
  const add = (col) => { const key = col.map((v) => v >> 3).join(','); const e = counts.get(key) || { n: 0, col }; e.n++; counts.set(key, e); };
  for (let i = 0; i < w; i++) { add(px(i, 0)); add(px(i, h - 1)); }
  for (let j = 0; j < h; j++) { add(px(0, j)); add(px(w - 1, j)); }
  const bg = [...counts.values()].sort((a, b) => b.n - a.n)[0].col;
  let best = null, bestD = 0;
  for (let j = 1; j < h - 1; j++) for (let i = 1; i < w - 1; i++) {
    const col = px(i, j);
    const d = Math.abs(col[0] - bg[0]) + Math.abs(col[1] - bg[1]) + Math.abs(col[2] - bg[2]);
    if (d > bestD) { bestD = d; best = col; }
  }
  const hex = (col) => '#' + col.map((v) => v.toString(16).padStart(2, '0')).join('');
  return { bg: hex(bg), text: best && bestD > 60 ? hex(best) : (bg[0] + bg[1] + bg[2] < 384 ? '#ffffff' : '#000000') };
}

// A text object that replaces a line of the PDF: covers the original and redraws it.
function lineToObject(p, l) {
  const rect = lineRect(l);
  const { font, name } = detectFont(p, l);
  const colors = detectColors(p, rect);
  const size = Math.round(l.size * 10) / 10;
  return {
    id: uid(), type: 'text', text: l.str, original: l.str, lineKey: l.key,
    color: colors.text, font, size, rot: l.rot, x: l.x, y: l.y,
    anchor: isNumber(l.str) ? 'right' : 'left',
    cover: { ...rect, color: colors.bg },
    lines: (p.vlines || []).map((v) => clipLine(v, rect)).filter(Boolean),
    detectedName: name, detectedSize: size, detectedFont: font, detectedColor: colors.text,
    lossy: !!l.lossy || (!l.script && indic.LEGACY_FONT.test(name)),
  };
}

// Amounts like "2,000.00", "1286,015.16" or "(500)" — usually right-aligned in tables.
const isNumber = (str) => /^\s*[-(₹$€£]?\s*\d[\d,]*(\.\d+)?\s*[)%]?\s*$/.test(str);

function editLine(p, l) {
  openTextEditor(p, 0, 0, null, lineToObject(p, l));
}

// pdf-lib's built-in fonts, loaded once, for measuring text exactly as it will be saved.
const stdFonts = {};
(async () => {
  try {
    const doc = await PDFDocument.create();
    for (const name of Object.keys(FONT_CSS)) stdFonts[name] = await doc.embedFont(StandardFonts[name]);
  } catch (err) { console.warn('Font metrics unavailable', err); }
})();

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
  trackTool('rotate');
  closeTextEditor(false);
  const before = snapshot();
  p.extraRotate = mod360(p.extraRotate + delta);
  layoutPage(p);
  commit(before);
}

function deletePage(p) {
  trackTool('deletepage');
  if (state.pages.filter((q) => !q.deleted).length <= 1) return;
  closeTextEditor(false);
  const before = snapshot();
  p.deleted = true;
  if (state.selected?.page === p) state.selected = null;
  updatePageLabels();
  commit(before);
  toast('Page deleted. Press Undo to bring it back.');
}

const MIN_ZOOM = 0.25, MAX_ZOOM = 4;

// Change the zoom. `anchor` ({ x, y } on screen) stays over the same spot of the page;
// without it, the page stays at the same place in the document.
function setZoom(z, anchor = null, moveTo = anchor) {
  z = Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, z));
  closeTextEditor(false);
  const main = els.viewer.parentElement;
  let pin = null;
  if (anchor) {
    const el = document.elementFromPoint(anchor.x, anchor.y)?.closest('.page');
    const p = el && state.pages.find((q) => q.box === el);
    if (p) { const r = el.getBoundingClientRect(); pin = { p, fx: (anchor.x - r.left) / r.width, fy: (anchor.y - r.top) / r.height }; }
  }
  const ratio = main.scrollTop / Math.max(1, main.scrollHeight);
  state.zoom = z;
  for (const p of state.pages) layoutPage(p);
  if (pin) {
    const r = pin.p.box.getBoundingClientRect();
    main.scrollLeft += r.left + pin.fx * r.width - moveTo.x;
    main.scrollTop += r.top + pin.fy * r.height - moveTo.y;
  } else main.scrollTop = ratio * main.scrollHeight;
  updateButtons();
}

// The zoom at which the widest page fills the screen width.
function fitWidthZoom() {
  const main = els.viewer.parentElement;
  const widest = Math.max(...state.pages.filter((p) => !p.deleted).map((p) => p.pdfPage.getViewport({ scale: 1, rotation: viewRotation(p) }).width));
  return widest > 0 ? (main.clientWidth - 24) / widest : 1;
}

// ---------- Pinch to zoom, two fingers to move (phones and tablets) ----------
let pinch = null;
{
  const main = els.viewer.parentElement;
  const mid = (t) => ({ x: (t[0].clientX + t[1].clientX) / 2, y: (t[0].clientY + t[1].clientY) / 2 });
  const dist = (t) => Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY);
  main.addEventListener('touchstart', (e) => {
    if (e.touches.length !== 2 || els.viewer.hidden) return;
    e.preventDefault();
    cancelAllDrags();
    closeTextEditor(false);
    const m = mid(e.touches);
    const vr = els.viewer.getBoundingClientRect();
    pinch = { d0: dist(e.touches), m0: m, m, scale: 1, left: main.scrollLeft, top: main.scrollTop };
    els.viewer.style.transformOrigin = `${m.x - vr.left}px ${m.y - vr.top}px`;
  }, { passive: false });
  main.addEventListener('touchmove', (e) => {
    if (!pinch || e.touches.length < 2) return;
    e.preventDefault();
    pinch.m = mid(e.touches);
    pinch.scale = Math.min(MAX_ZOOM / state.zoom, Math.max(MIN_ZOOM / state.zoom, dist(e.touches) / pinch.d0));
    const dx = pinch.m.x - pinch.m0.x, dy = pinch.m.y - pinch.m0.y;
    // Show the change straight away; the pages are redrawn sharp when the fingers lift.
    els.viewer.style.transform = `translate(${dx}px, ${dy}px) scale(${pinch.scale})`;
  }, { passive: false });
  const finish = (e) => {
    if (!pinch || e.touches.length >= 2) return;
    const g = pinch;
    pinch = null;
    els.viewer.style.transform = '';
    els.viewer.style.transformOrigin = '';
    if (Math.abs(g.scale - 1) > 0.02) setZoom(state.zoom * g.scale, g.m0, g.m);
    else { main.scrollLeft = g.left - (g.m.x - g.m0.x); main.scrollTop = g.top - (g.m.y - g.m0.y); }
  };
  main.addEventListener('touchend', finish);
  main.addEventListener('touchcancel', finish);
}

// ---------- Export ----------
// Builds the edited PDF. Used by both Preview and Download, so they always match.
async function buildPdf() {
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

  // Indian-script text is shaped with HarfBuzz and saved as letter outlines, so it
  // looks exactly as on screen in every PDF viewer.
  const scripts = new Set();
  for (const p of state.pages) if (!p.deleted) for (const o of p.objects) {
    const k = o.type === 'text' && indic.fontScript(o.text);
    if (k) scripts.add(k);
  }
  if (scripts.size) await indic.prepare(scripts);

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
      if (o.type === 'check') {
        // A form checkbox stays a working form field: just switch it on or off.
        if (o.field) {
          try {
            const cb = doc.getForm().getCheckBox(o.field);
            if (o.mark === 'none') cb.uncheck(); else cb.check();
            continue;
          } catch (err) { console.warn('Form checkbox not found, drawing the mark instead', err); }
        }
        const x = Math.min(o.x1, o.x2), y = Math.min(o.y1, o.y2), w = Math.abs(o.x2 - o.x1), h = Math.abs(o.y2 - o.y1);
        if (o.clear) {
          const i = Math.max(0.6, Math.min(w, h) * 0.14);
          page.drawRectangle({ x: x + i, y: y + i, width: w - 2 * i, height: h - 2 * i, color: rgb(1, 1, 1) });
        }
        for (const [a, b] of checkStrokes(o)) {
          page.drawLine({ start: { x: a[0], y: a[1] }, end: { x: b[0], y: b[1] }, thickness: checkWidth(o), color: hexToRgb(o.color), lineCap: LineCapStyle.Round });
        }
        continue;
      }
      if (o.type === 'line') {
        drawPdfLine(page, o);
      } else if (o.type === 'rect') {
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
        if (o.cover) {
          const c = o.cover;
          page.drawRectangle({ x: Math.min(c.x1, c.x2), y: Math.min(c.y1, c.y2),
            width: Math.abs(c.x2 - c.x1), height: Math.abs(c.y2 - c.y1), color: hexToRgb(c.color) });
          // Put back any lines of the document (underlines, table borders…) that the cover hid.
          for (const l of o.lines || []) drawPdfLine(page, l);
        }
        if (!o.text) continue;
        const key = indic.fontScript(o.text);
        if (key) {
          const bold = /Bold/.test(o.font);
          const a = (o.rot * Math.PI) / 180, lh = o.size * LINE_HEIGHT;
          o.text.split('\n').forEach((line, i) => {
            if (!line.trim()) return;
            const { d } = indic.linePath(line, key, bold, o.size);
            if (d) page.drawSvgPath(d, { x: o.x + Math.sin(a) * i * lh, y: o.y - Math.cos(a) * i * lh,
              rotate: degrees(o.rot), color: hexToRgb(o.color), borderWidth: 0 });
          });
          continue;
        }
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
  return { bytes: await doc.save(), replacedChars };
}

function drawPdfLine(page, l) {
  page.drawLine({
    start: { x: l.x1, y: l.y1 }, end: { x: l.x2, y: l.y2 },
    thickness: l.width, color: hexToRgb(l.color),
    dashArray: l.dash && l.dash.length ? l.dash : undefined,
    dashPhase: l.dash && l.dash.length ? l.phase || 0 : undefined,
    lineCap: l.cap === 'round' ? LineCapStyle.Round : l.cap === 'square' ? LineCapStyle.Projecting : LineCapStyle.Butt,
  });
}

function saveBytes(bytes) {
  const blob = new Blob([bytes], { type: 'application/pdf' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = state.fileName.replace(/\.pdf$/i, '') + '-edited.pdf';
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}

async function download() {
  closeTextEditor(false);
  setLoading(true, 'Preparing your PDF…');
  try {
    const { bytes, replacedChars } = preview.bytes && preview.version === state.version
      ? preview : await buildPdf();
    saveBytes(bytes);
    track('download');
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

// ---------- Preview ----------
// Shows the real output file (built exactly as it will be downloaded), read-only.
const preview = { bytes: null, replacedChars: false, version: -1, pdf: null, token: 0 };

async function showPreview(push = true) {
  closeTextEditor(false);
  if (push && history.state?.view !== 'preview') history.pushState({ view: 'preview' }, '');
  if (push) track('preview');
  setMode('preview');
  const token = ++preview.token;
  els.previewPages.textContent = '';
  setLoading(true, 'Building preview…');
  try {
    if (preview.version !== state.version || !preview.bytes) {
      const built = await buildPdf();
      Object.assign(preview, built, { version: state.version });
    }
    preview.pdf?.loadingTask?.destroy();
    preview.pdf = await pdfjsLib.getDocument({
      data: preview.bytes.slice(), cMapUrl: VENDOR + 'cmaps/', cMapPacked: true,
      standardFontDataUrl: VENDOR + 'standard_fonts/', wasmUrl: VENDOR + 'wasm/', iccUrl: VENDOR + 'iccs/',
    }).promise;
    setLoading(false);
    const n = preview.pdf.numPages;
    els.previewInfo.textContent = `${n} page${n === 1 ? '' : 's'} · this is exactly what you’ll download` +
      (preview.replacedChars ? ' · some unsupported characters show as “?”' : '');
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const avail = Math.min(els.preview.clientWidth - 48, 1000);
    for (let i = 1; i <= n; i++) {
      if (token !== preview.token) return;
      const page = await preview.pdf.getPage(i);
      const base = page.getViewport({ scale: 1 });
      const vp = page.getViewport({ scale: Math.min(1.5, avail / base.width) });
      const wrap = document.createElement('div');
      wrap.className = 'preview-page';
      const label = document.createElement('div');
      label.className = 'page-bar';
      label.textContent = `Page ${i} of ${n}`;
      const c = document.createElement('canvas');
      c.width = Math.floor(vp.width * dpr); c.height = Math.floor(vp.height * dpr);
      c.style.width = vp.width + 'px'; c.style.height = vp.height + 'px';
      wrap.append(label, c);
      els.previewPages.appendChild(wrap);
      await page.render({ canvas: c, canvasContext: c.getContext('2d'), viewport: vp,
        transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : null }).promise;
    }
  } catch (err) {
    console.error(err);
    toast('Could not build the preview: ' + (err.message || err), true);
    setMode('edit');
  } finally {
    setLoading(false);
  }
}

function setMode(mode) {
  const isPreview = mode === 'preview';
  if (!isPreview) { preview.token++; preview.pdf?.loadingTask?.destroy(); preview.pdf = null; els.previewPages.textContent = ''; }
  els.preview.hidden = !isPreview;
  els.viewer.hidden = isPreview;
  els.toolbar.hidden = isPreview;
  els.history.hidden = isPreview;
  if (isPreview) { els.editHint.hidden = true; document.documentElement.style.setProperty('--toast-bottom', '24px'); closeTextEditor(false); } else updateEditHint();
  els.tabEdit.classList.toggle('active', !isPreview);
  els.tabPreview.classList.toggle('active', isPreview);
  els.tabEdit.setAttribute('aria-selected', String(!isPreview));
  els.tabPreview.setAttribute('aria-selected', String(isPreview));
  const main = els.viewer.parentElement;
  if (isPreview) { if (!els.preview.dataset.on) preview.editScroll = main.scrollTop; main.scrollTop = 0; els.preview.dataset.on = '1'; }
  else if (els.preview.dataset.on) { delete els.preview.dataset.on; main.scrollTop = preview.editScroll || 0; }
}

// ---------- Landing ⇄ editor ⇄ preview, following the browser's Back / Forward ----------
const LANDING_TITLE = document.title;

function showLanding() {
  closeTextEditor(false);
  closeLineMenu();
  hideHoverTip();
  const main = els.viewer.parentElement;
  if (!els.preview.hidden) setMode('edit');
  if (!els.viewer.hidden) state.editScroll = main.scrollTop;
  for (const el of [els.viewer, els.toolbar, els.history, els.actions, els.tabs, els.preview, els.editHint]) el.hidden = true;
  document.documentElement.style.setProperty('--toast-bottom', '24px');
  els.landing.hidden = false;
  document.body.classList.add('is-landing');
  // Offer a way back into the file that's still open.
  els.lpResume.hidden = !state.pdf;
  if (state.pdf) els.lpResumeName.textContent = state.fileName;
  document.title = LANDING_TITLE;
  main.scrollTop = 0;
}

function showEditor(fresh = false) {
  els.landing.hidden = true;
  els.landing.classList.remove('drag');
  document.body.classList.remove('is-landing');
  els.viewer.hidden = false;
  if (fresh) {
    // Phones: start with the page fitting the screen width.
    const fit = fitWidthZoom();
    state.zoom = Math.max(MIN_ZOOM, Math.min(1.25, fit));
    buildViewer();
  }
  for (const el of [els.toolbar, els.history, els.actions, els.tabs]) el.hidden = false;
  setMode('edit');
  document.title = state.fileName + ' · PDFs Lab';
  els.viewer.parentElement.scrollTop = state.editScroll || 0;
}

function leavePreview() {
  if (history.state?.view === 'preview') history.back(); // popstate switches back to editing
  else setMode('edit');
}

window.addEventListener('popstate', (e) => {
  const view = e.state?.view;
  if (!state.pdf || !view) { if (els.landing.hidden) showLanding(); return; }
  if (!els.landing.hidden) showEditor();
  if (view === 'preview') showPreview(false);
  else if (!els.preview.hidden) setMode('edit');
});

els.lpResume.addEventListener('click', () => {
  showEditor();
  history.pushState({ view: 'editor' }, '');
});
els.brandLink.addEventListener('click', (e) => {
  e.preventDefault();
  if (els.landing.hidden) { showLanding(); history.pushState(null, ''); }
});

// ---------- Feedback ----------
function openFeedback() {
  els.fbStatus.textContent = '';
  els.fbStatus.className = 'fb-status';
  els.fbSend.disabled = false;
  els.fbDialog.showModal();
  els.fbMessage.focus();
}
els.fbForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (e.submitter?.value === 'cancel') { els.fbDialog.close(); return; }
  const message = els.fbMessage.value.trim();
  if (!message) { els.fbMessage.focus(); return; }
  els.fbSend.disabled = true;
  els.fbStatus.textContent = 'Sending…';
  els.fbStatus.className = 'fb-status';
  try {
    const r = await fetch('/api/feedback', { method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ message, email: els.fbEmail.value.trim(), page: els.landing.hidden ? 'editor' : 'home' }) });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(data.error || 'Your message couldn’t be sent. Please try again.');
    els.fbForm.reset();
    els.fbDialog.close();
    toast('Thanks! Your feedback was sent.');
  } catch (err) {
    els.fbStatus.textContent = err.message.startsWith('Failed to fetch') ? 'You seem to be offline. Please try again.' : err.message;
    els.fbStatus.className = 'fb-status error';
    els.fbSend.disabled = false;
  }
});
document.querySelectorAll('.open-feedback').forEach((b) => b.addEventListener('click', openFeedback));

// ---------- Wiring ----------
// Every "Choose a PDF" button on the landing page opens the file picker.
document.querySelectorAll('#dropzone, .open-pdf').forEach((b) => b.addEventListener('click', () => {
  if (state.undo.length && !confirmDiscard()) return;
  els.fileInput.click();
}));
els.open.addEventListener('click', () => {
  if (state.undo.length && !confirmDiscard()) return;
  els.fileInput.click();
});
els.fileInput.addEventListener('change', () => openFile(els.fileInput.files[0]));
els.notPdf.addEventListener('close', () => { if (els.notPdf.returnValue === 'choose') els.fileInput.click(); });

function confirmDiscard() {
  return window.confirm('Open another file? Edits you haven’t downloaded will be lost.');
}

// Drag & drop anywhere on the page.
['dragenter', 'dragover'].forEach((ev) => document.addEventListener(ev, (e) => {
  if (![...(e.dataTransfer?.types || [])].includes('Files')) return;
  e.preventDefault();
  if (!els.landing.hidden) els.landing.classList.add('drag');
}));
['dragleave', 'drop'].forEach((ev) => document.addEventListener(ev, (e) => {
  if (ev === 'dragleave' && e.relatedTarget) return;
  els.landing.classList.remove('drag');
}));
document.addEventListener('drop', (e) => {
  const file = e.dataTransfer?.files?.[0];
  if (!file) return;
  e.preventDefault();
  if (file.type.startsWith('image/') && state.pdf) { loadImage(file); return; }
  if (state.undo.length && !confirmDiscard()) return;
  openFile(file);
});

document.querySelectorAll('.tool[data-tool]').forEach((b) => b.addEventListener('click', () => {
  const wasOpen = !els.lineMenu.hidden;
  setTool(b.dataset.tool);
  if (b === els.lineBtn && !wasOpen) openLineMenu();
}));
els.lmStyles.addEventListener('click', (e) => { const b = e.target.closest('[data-style]'); if (b) setLineOption('style', b.dataset.style); });
els.lmStyles.addEventListener('keydown', (e) => {
  if (!['ArrowDown', 'ArrowUp', 'ArrowLeft', 'ArrowRight'].includes(e.key)) return;
  e.preventDefault();
  const btns = [...els.lmStyles.querySelectorAll('button:not([hidden])')];
  const i = btns.findIndex((b) => b.getAttribute('aria-checked') === 'true');
  const next = btns[(i + (e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : -1) + btns.length) % btns.length];
  setLineOption('style', next.dataset.style);
  next.focus();
});
els.lmWidth.addEventListener('input', () => setLineOption('width', els.lmWidth.value));
els.lmWidthNum.addEventListener('change', () => setLineOption('width', els.lmWidthNum.value));
els.lmChips.addEventListener('click', (e) => { const b = e.target.closest('[data-w]'); if (b) setLineOption('width', b.dataset.w); });
els.lmColors.addEventListener('click', (e) => { const b = e.target.closest('[data-c]'); if (b) setLineOption('color', b.dataset.c); });
els.lmColor.addEventListener('input', () => setLineOption('color', els.lmColor.value));
els.lineMenu.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); closeLineMenu(); els.lineBtn.focus(); } });
// Close the dropdown when clicking anywhere else (drawing on the page included).
document.addEventListener('pointerdown', (e) => {
  if (!els.lineMenu.hidden && !els.lineMenu.contains(e.target) && !els.lineBtn.contains(e.target)) closeLineMenu();
}, true);
window.addEventListener('resize', closeLineMenu);
els.imageBtn.addEventListener('click', () => els.imageInput.click());
els.imageInput.addEventListener('change', () => { if (els.imageInput.files[0]) loadImage(els.imageInput.files[0]); els.imageInput.value = ''; });

els.color.addEventListener('change', () => applyPropToSelected('color'));
els.font.addEventListener('change', () => applyPropToSelected('font'));
els.fontSize.addEventListener('change', () => applyPropToSelected('fontSize'));
els.strokeWidth.addEventListener('change', () => applyPropToSelected('strokeWidth'));
els.lineStyle.addEventListener('change', () => {
  state.lineStyle = els.lineStyle.value;
  applyPropToSelected('lineStyle');
  syncLineMenu();
});
els.tabEdit.addEventListener('click', leavePreview);
els.tabPreview.addEventListener('click', () => showPreview());
els.previewBack.addEventListener('click', leavePreview);
els.previewDownload.addEventListener('click', download);

els.undo.addEventListener('click', undo);
els.redo.addEventListener('click', redo);
els.del.addEventListener('click', deleteSelected);

// ---------- Typing Indian languages with English letters ----------
// The language is picked from the PDF (most common Indian script on the page or document);
// people can change it, and it is remembered for the document.
const TL_KEY = 'pdfslab.typeLang';
const typing = { lang: null, cands: [], word: null, skip: null };
const SCRIPT_LANG = { deva: 'deva', beng: 'beng', guru: 'guru', gujr: 'gujr', orya: 'orya', taml: 'taml', telu: 'telu', knda: 'knda', mlym: 'mlym' };

(function buildLangSelect() {
  els.popTlLang.append(new Option('English', ''));
  for (const [k, l] of Object.entries(translit.LANGS)) els.popTlLang.append(new Option(`${l.native} ${l.name}`, k));
})();

function documentScript(p) {
  const count = {};
  const add = (pg, w) => { for (const l of pg.lines || []) if (l.script) count[l.script] = (count[l.script] || 0) + w; };
  add(p, 3); // the current page counts most
  for (const q of state.pages) if (q !== p) add(q, 1);
  return Object.keys(count).sort((a, b) => count[b] - count[a])[0] || null;
}

function setupTyping(p, draft) {
  typing.cands = []; typing.skip = null;
  let lang;
  if (state.typeLang !== undefined) lang = state.typeLang; // chosen for this document
  else {
    const fromText = indic.detectScript(draft.text);
    const fromDoc = documentScript(p);
    const hasText = state.pages.some((q) => q.lines?.length);
    let saved = null;
    try { saved = localStorage.getItem(TL_KEY); } catch { /* storage off */ }
    // A picture-only PDF has no text to detect, so use the last language chosen.
    // Editing an English line keeps English typing.
    const english = !fromText && /[A-Za-z]/.test(draft.text);
    // Language pages (e.g. /edit-tamil-pdf/) preset their language when the PDF doesn't say.
    const pageLang = translit.LANGS[document.body.dataset.typeLang] ? document.body.dataset.typeLang : null;
    lang = english ? null : SCRIPT_LANG[fromText || fromDoc] || pageLang || (!hasText && translit.LANGS[saved] ? saved : null);
  }
  if (!p.lines && !p.linesLoading && state.typeLang === undefined) {
    loadLines(p).then(() => { if (textEditor?.p === p && !els.popText.value.trim()) setupTyping(p, textEditor.draft); });
  }
  setTypingLang(lang || null);
}

function setTypingLang(lang) {
  typing.lang = lang;
  els.popTlLang.value = lang || '';
  const l = translit.LANGS[lang];
  if (l) {
    const ex = l.example.split(' ').map((w) => translit.suggest(w, lang)[0]).join(' ');
    els.popTlHint.textContent = `${l.example} → ${ex}`;
    els.popTlHint.title = `Type ${l.name} with English letters, e.g. ${l.example} → ${ex}. Space accepts the first suggestion.`;
    translit.loadWords(lang).then(() => { if (typing.lang === lang) updateSuggestions(); });
    const sc = translit.scriptOfLang(lang);
    indic.loadScreenFont(sc, false);
    indic.prepare([sc]).catch(() => {});
  } else {
    els.popTlHint.textContent = 'Pick a language to type it in English letters';
    els.popTlHint.title = '';
  }
  updateSuggestions();
}

els.popTlLang.addEventListener('change', () => {
  const lang = els.popTlLang.value || null;
  state.typeLang = lang;
  try { if (lang) localStorage.setItem(TL_KEY, lang); } catch { /* storage off */ }
  setTypingLang(lang);
  els.popText.focus();
});

// The English-letter word just before the cursor, if any.
function wordBeforeCaret(end = els.popText.selectionStart) {
  const ta = els.popText;
  if (ta.selectionStart !== ta.selectionEnd) return null;
  const m = ta.value.slice(0, end).match(/[A-Za-z]+$/);
  return m ? { start: end - m[0].length, end, word: m[0] } : null;
}

function updateSuggestions() {
  const w = typing.lang && wordBeforeCaret();
  typing.word = w;
  typing.cands = w && !(typing.skip && typing.skip.start === w.start && w.word.startsWith(typing.skip.word))
    ? translit.suggest(w.word, typing.lang, 4) : [];
  const box = els.popCands;
  box.replaceChildren();
  box.hidden = !typing.cands.length;
  // Show the first suggestion on the page while typing.
  if (textEditor) {
    const v = els.popText.value;
    const shown = typing.cands.length ? v.slice(0, w.start) + typing.cands[0] + v.slice(w.end) : v;
    if (shown !== textEditor.draft.text) { textEditor.draft.text = shown; onDraftChange(); }
  }
  if (!typing.cands.length) { if (textEditor) positionPopover(); return; }
  typing.cands.forEach((c, i) => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = i ? '' : 'first';
    b.title = i ? `Press ${i + 1}` : 'Press Space or Enter';
    b.append(c);
    const k = document.createElement('kbd'); k.textContent = i + 1; b.append(k);
    b.addEventListener('mousedown', (e) => e.preventDefault());
    b.addEventListener('click', () => commitWord(c));
    box.append(b);
  });
  const en = document.createElement('button');
  en.type = 'button'; en.className = 'en'; en.textContent = `${w.word} (English)`; en.title = 'Keep it in English (Esc)';
  en.addEventListener('mousedown', (e) => e.preventDefault());
  en.addEventListener('click', keepEnglish);
  box.append(en);
  positionPopover();
}

function replaceRange(start, end, text) {
  const ta = els.popText;
  ta.setRangeText(text, start, end, 'end');
}

// Space, punctuation or a digit after a word turns it into the chosen script.
function commitBeforeBoundary() {
  const ta = els.popText;
  const w = wordBeforeCaret(ta.selectionStart - 1);
  if (!w || (typing.skip && typing.skip.start === w.start)) { typing.skip = null; return; }
  const best = translit.suggest(w.word, typing.lang)[0];
  if (!best) return;
  trackTool('indictype');
  const caret = ta.selectionStart;
  replaceRange(w.start, w.end, best);
  const pos = caret - w.word.length + best.length;
  ta.setSelectionRange(pos, pos);
}

function commitWord(text) {
  const w = typing.word;
  if (!w) return;
  replaceRange(w.start, w.end, text);
  trackTool('indictype');
  typing.skip = null;
  syncDraftText();
  updateSuggestions();
  els.popText.focus();
}

function keepEnglish() {
  if (typing.word) typing.skip = { start: typing.word.start, word: typing.word.word };
  updateSuggestions();
  els.popText.focus();
}
els.popText.addEventListener('click', updateSuggestions);
els.popText.addEventListener('keyup', (e) => { if (/^Arrow|Home|End/.test(e.key)) updateSuggestions(); });

// Popup editor controls
els.popText.addEventListener('input', (e) => {
  if (!textEditor) return;
  if (typing.lang && e.data && /[^A-Za-z]$/.test(e.data)) commitBeforeBoundary();
  syncDraftText();
  updateSuggestions();
});
// The typing box grows with its text (up to its maximum height), so nothing hides behind a scrollbar.
function fitTextBox() {
  const ta = els.popText;
  ta.style.height = 'auto';
  ta.style.height = Math.min(ta.scrollHeight + 4, 160) + 'px';
}
function syncDraftText() {
  fitTextBox();
  const d = textEditor.draft;
  const before = indic.fontScript(d.text);
  d.text = els.popText.value;
  const key = indic.fontScript(d.text);
  if (key !== before) {
    if (key) { indic.loadScreenFont(key, /Bold/.test(d.font)).then(redrawAll); indic.prepare([key]).then(redrawAll, () => {}); }
  }
  if (key || before) updateMapping();
  onDraftChange();
}
els.popText.addEventListener('keydown', (e) => {
  e.stopPropagation();
  if (typing.cands.length && !e.isComposing) {
    const n = /^[1-9]$/.test(e.key) ? +e.key : 0;
    if (e.key === 'Enter' || e.key === 'Tab' || (n && n <= typing.cands.length)) {
      e.preventDefault(); commitWord(typing.cands[n ? n - 1 : 0]); return;
    }
    if (e.key === 'Escape') { e.preventDefault(); keepEnglish(); return; }
  }
  if (e.key === 'Escape') { e.preventDefault(); closeTextEditor(true); }
  else if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); closeTextEditor(false); } // Shift+Enter = new line
});
const setStyle = () => {
  const d = textEditor.draft;
  d.font = joinFont(els.popFamily.value, els.popBold.classList.contains('on'), els.popItalic.classList.contains('on'));
  updateMapping();
  onDraftChange();
};
els.popFamily.addEventListener('change', setStyle);
els.popBold.addEventListener('click', () => { els.popBold.classList.toggle('on'); setStyle(); });
els.popItalic.addEventListener('click', () => { els.popItalic.classList.toggle('on'); setStyle(); });
els.popSize.addEventListener('input', () => { if (+els.popSize.value >= 4) { textEditor.draft.size = clamp(+els.popSize.value, 4, 200); onDraftChange(); } });
els.popColor.addEventListener('input', () => { textEditor.draft.color = els.popColor.value; onDraftChange(); });
els.popApply.addEventListener('click', () => closeTextEditor(false));
els.popCancel.addEventListener('click', () => closeTextEditor(true));
els.popClose.addEventListener('click', () => closeTextEditor(true));
els.popRemove.addEventListener('click', removeEditedText);
els.pop.addEventListener('keydown', (e) => { if (e.key === 'Escape') { e.stopPropagation(); closeTextEditor(true); } });
els.viewer.parentElement.addEventListener('scroll', () => { positionPopover(); hideHoverTip(); }, { passive: true });
window.addEventListener('resize', positionPopover);

// First-time tips for Edit text
const HINT_KEY = 'pdfEditor.editHintDismissed';
function updateEditHint() {
  let dismissed = false;
  try { dismissed = localStorage.getItem(HINT_KEY) === '1'; } catch { /* storage unavailable */ }
  const show = state.tool === 'edittext' && !dismissed && !els.viewer.hidden;
  els.editHint.hidden = !show;
  document.documentElement.style.setProperty('--toast-bottom', show ? '96px' : '24px');
  if (state.tool === 'edittext') {
    // Briefly pulse the editable text so people notice it.
    els.viewer.classList.remove('pulse');
    void els.viewer.offsetWidth;
    els.viewer.classList.add('pulse');
    setTimeout(() => els.viewer.classList.remove('pulse'), 1800);
  }
}
els.editHintClose.addEventListener('click', () => {
  try { localStorage.setItem(HINT_KEY, '1'); } catch { /* ignore */ }
  els.editHint.hidden = true;
  document.documentElement.style.setProperty('--toast-bottom', '24px');
});
els.nudgeGroup.addEventListener('click', (e) => {
  const b = e.target.closest('button[data-nudge]');
  if (!b) return;
  const [dx, dy] = b.dataset.nudge.split(',').map(Number);
  nudge(dx, dy, e.shiftKey ? 10 : 1);
});
els.zoomIn.addEventListener('click', () => setZoom(ZOOMS.find((z) => z > state.zoom + 0.01) ?? MAX_ZOOM));
els.zoomOut.addEventListener('click', () => setZoom([...ZOOMS].reverse().find((z) => z < state.zoom - 0.01) ?? MIN_ZOOM));
els.zoomLabel.addEventListener('click', () => setZoom(fitWidthZoom()));
els.download.addEventListener('click', download);

document.addEventListener('keydown', (e) => {
  if (!state.pdf) return;
  if (els.fbDialog.open) return;
  const typing = e.target.matches('input, textarea, select');
  const mod = e.ctrlKey || e.metaKey;
  if (!els.preview.hidden) {
    if (e.key === 'Escape') leavePreview();
    if (mod && e.key.toLowerCase() === 's') { e.preventDefault(); download(); }
    return;
  }
  if (mod && e.key.toLowerCase() === 'z' && !typing) { e.preventDefault(); e.shiftKey ? redo() : undo(); return; }
  if (mod && e.key.toLowerCase() === 'y' && !typing) { e.preventDefault(); redo(); return; }
  if (mod && e.key.toLowerCase() === 's') { e.preventDefault(); download(); return; }
  if (typing || mod || e.altKey) return;
  const arrows = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
  if (arrows[e.key] && state.selected) { e.preventDefault(); nudge(...arrows[e.key], e.shiftKey ? 10 : 1); return; }
  if (e.key === 'Delete' || e.key === 'Backspace') { if (state.selected) { e.preventDefault(); deleteSelected(); } return; }
  if (e.key === 'Escape') { setTool('select'); select(null, null); return; }
  const keyTool = { l: 'line', e: 'edittext', v: 'select', t: 'text', d: 'draw', h: 'highlight', w: 'whiteout', r: 'box', x: 'check' }[e.key.toLowerCase()];
  if (keyTool) setTool(keyTool);
  if (e.key.toLowerCase() === 'i') els.imageInput.click();
});

window.addEventListener('beforeunload', (e) => {
  if (state.undo.length) { e.preventDefault(); e.returnValue = ''; }
});
