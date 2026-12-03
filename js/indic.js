// Indian languages: finds which script a piece of text is in, shows it with a matching
// Noto font on screen, and shapes it with HarfBuzz (the engine browsers use) when saving,
// so joined letters, vowel signs and conjuncts come out exactly as they look on screen.
// Fonts and the shaping engine only download when Indian-script text is actually used.

const BASE = new URL('../', import.meta.url).href;

export const SCRIPTS = {
  deva: { from: 0x0900, to: 0x097f, file: 'devanagari', font: 'Noto Sans Devanagari', lang: 'Hindi', script: 'Devanagari' },
  beng: { from: 0x0980, to: 0x09ff, file: 'bengali', font: 'Noto Sans Bengali', lang: 'Bengali', script: 'Bengali' },
  guru: { from: 0x0a00, to: 0x0a7f, file: 'gurmukhi', font: 'Noto Sans Gurmukhi', lang: 'Punjabi', script: 'Gurmukhi' },
  gujr: { from: 0x0a80, to: 0x0aff, file: 'gujarati', font: 'Noto Sans Gujarati', lang: 'Gujarati', script: 'Gujarati' },
  orya: { from: 0x0b00, to: 0x0b7f, file: 'oriya', font: 'Noto Sans Oriya', lang: 'Odia', script: 'Odia' },
  taml: { from: 0x0b80, to: 0x0bff, file: 'tamil', font: 'Noto Sans Tamil', lang: 'Tamil', script: 'Tamil' },
  telu: { from: 0x0c00, to: 0x0c7f, file: 'telugu', font: 'Noto Sans Telugu', lang: 'Telugu', script: 'Telugu' },
  knda: { from: 0x0c80, to: 0x0cff, file: 'kannada', font: 'Noto Sans Kannada', lang: 'Kannada', script: 'Kannada' },
  mlym: { from: 0x0d00, to: 0x0d7f, file: 'malayalam', font: 'Noto Sans Malayalam', lang: 'Malayalam', script: 'Malayalam' },
};
const KEYS = Object.keys(SCRIPTS);

export function scriptOf(cp) {
  if (cp < 0x0900 || cp > 0x0d7f) return cp >= 0xa8e0 && cp <= 0xa8ff ? 'deva' : null;
  for (const k of KEYS) if (cp >= SCRIPTS[k].from && cp <= SCRIPTS[k].to) return k;
  return null;
}

// The main Indian script in a piece of text, or null if there is none.
export function detectScript(text) {
  if (!text || !/[ऀ-ൿ꣠-ꣿ]/.test(text)) return null;
  const counts = {};
  for (const ch of text) { const k = scriptOf(ch.codePointAt(0)); if (k) counts[k] = (counts[k] || 0) + 1; }
  return Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0] || null;
}

// Which Noto font to draw text with: its Indian script, or Devanagari's for English text
// with a ₹ sign (the built-in PDF fonts have no ₹).
export const fontScript = (text) => detectScript(text) || (/\u20b9/.test(text || '') ? 'deva' : null);

// A friendly language name. Some scripts are shared, so look for tell-tale letters and words.
export function languageOf(text, key = detectScript(text)) {
  if (!key) return null;
  if (key === 'deva') {
    if (/ळ|\b(आहे|आणि|नाही|आहेत|करा|त्यांनी)\b|च्या|ला\s/.test(text)) return 'Marathi';
    if (/\b(है|हैं|और|का|की|के|में|से|को)\b/.test(text) || /है|हैं|में/.test(text)) return 'Hindi';
    return 'Hindi / Marathi';
  }
  if (key === 'beng') return /[ৰৱ]/.test(text) ? 'Assamese' : 'Bengali';
  return SCRIPTS[key].lang;
}

// Text read from a PDF sometimes comes back in drawing order or split apart: a vowel sign
// drawn to the left of its letter (ெ in சொ, ि in कि) comes first, or a space lands between a
// letter and its vowel sign (ச ொ). Put such text back into proper typing order.
const PRE_BASE = '\u093f\u09bf\u09c7\u09c8\u0a3f\u0abf\u0b47\u0bc6\u0bc7\u0bc8\u0d46\u0d47\u0d48';
const isConsonant = (cp) => { const k = scriptOf(cp); if (!k) return false; const o = cp - SCRIPTS[k].from; return (o >= 0x15 && o <= 0x39) || (o >= 0x58 && o <= 0x5f); };
const isVirama = (c) => { const k = scriptOf(c.codePointAt(0)); return !!k && c.codePointAt(0) - SCRIPTS[k].from === 0x4d; };
const isNukta = (c) => { const k = scriptOf(c.codePointAt(0)); return !!k && c.codePointAt(0) - SCRIPTS[k].from === 0x3c; };
export function cleanText(str) {
  if (!str || !/[\u0900-\u0d7f]/.test(str)) return str;
  const chars = [...str.replace(/\s+(?=\p{M})/gu, '')]; // no space before a vowel sign or virama
  const out = [];
  for (let i = 0; i < chars.length; i++) {
    const c = chars[i], prev = out[out.length - 1];
    // A left-side vowel sign that doesn't follow a letter belongs after the next letter cluster.
    if (PRE_BASE.includes(c) && !(prev && (isConsonant(prev.codePointAt(0)) || isVirama(prev) || isNukta(prev)))) {
      let j = i + 1;
      while (j < chars.length && isConsonant(chars[j].codePointAt(0))) {
        j++;
        if (j < chars.length && isNukta(chars[j])) j++;
        if (j + 1 < chars.length && isVirama(chars[j]) && isConsonant(chars[j + 1].codePointAt(0))) { j++; continue; }
        break;
      }
      if (j > i + 1) { out.push(...chars.slice(i + 1, j), c); i = j - 1; continue; }
    }
    out.push(c);
  }
  return out.join('').normalize('NFC');
}

// Older Hindi "typing" fonts store English letters that only look like Hindi, so the
// real words can't be read back from the PDF.
export const LEGACY_FONT = /kruti|devlys|chanakya|walkman|shivaji|akruti|baamini|bamini|tscu|vanavil|amarujala|dv[-_ ]?ttyogesh|aps[-_ ]?dv|agra|shusha|saral|krishna|gist|bhaskar|nai ?dunia|sutonny|bijoy|anmol|gurbani ?akhar|nudi|baraha|ml-?tt|gopika/i;

// Names of common Indian-language fonts, so the popup can say what it found.
const KNOWN = /mangal|kokila|aparajita|utsaah|nirmala|latha|vijaya|gautami|vani|tunga|kartika|vrinda|shonar|raavi|shruti|kalinga|lohit|noto ?sans|noto ?serif|mukta|hind|poppins|baloo|tiro|sakal|arial unicode/i;
export const isIndicFontName = (name) => KNOWN.test(name || '') || LEGACY_FONT.test(name || '');

// CSS family for on-screen text in a script.
export const familyOf = (key) => `"PL ${key}", sans-serif`;

// @font-face rules: one family per script (used for edited text, includes English letters
// and digits so a mixed line looks the same as it will be saved) and a fallback family
// covering only Indian scripts (for typing boxes). Browsers only download what they use.
(function addFontFaces() {
  if (typeof document === 'undefined') return;
  const rules = [];
  for (const k of KEYS) {
    const s = SCRIPTS[k];
    const range = `U+${s.from.toString(16)}-${s.to.toString(16)}`;
    for (const w of [400, 700]) {
      const src = `url("${BASE}vendor/fonts/noto/${s.file}-${w}.ttf") format("truetype")`;
      rules.push(`@font-face{font-family:"PL ${k}";font-weight:${w};font-display:block;src:${src}}`);
      rules.push(`@font-face{font-family:"PL Indic";font-weight:${w};font-display:swap;unicode-range:${range},U+0964-0965,U+200C-200D;src:${src}}`);
    }
  }
  const style = document.createElement('style');
  style.textContent = rules.join('\n');
  document.head.appendChild(style);
})();

const fontLoads = new Map();
// Make sure the screen font for a script is ready (so measuring text is accurate).
export function loadScreenFont(key, bold) {
  const id = key + (bold ? 7 : 4);
  if (!fontLoads.has(id)) {
    fontLoads.set(id, document.fonts.load(`${bold ? 700 : 400} 16px "PL ${key}"`, 'क').then(() => true, () => false));
  }
  return fontLoads.get(id);
}
export const screenFontReady = (key, bold) => fontLoads.get(key + (bold ? 7 : 4)) && document.fonts.check(`${bold ? 700 : 400} 16px "PL ${key}"`);

// ---------- Shaping for saving ----------
let hbPromise = null, hb = null;
const faces = new Map(); // "deva700" -> { font, upem, glyphs: Map }

export function loadShaper() {
  hbPromise ??= import(`${BASE}vendor/harfbuzz/index.mjs`).then((m) => (hb = m));
  return hbPromise;
}

async function loadFace(key, bold) {
  const id = key + (bold ? 700 : 400);
  if (faces.has(id)) return faces.get(id);
  const p = (async () => {
    await loadShaper();
    const res = await fetch(`${BASE}vendor/fonts/noto/${SCRIPTS[key].file}-${bold ? 700 : 400}.ttf`);
    if (!res.ok) throw new Error(`Couldn't load the ${SCRIPTS[key].font} font`);
    const face = new hb.Face(new hb.Blob(new Uint8Array(await res.arrayBuffer())), 0);
    return { font: new hb.Font(face), upem: face.upem || 1000, glyphs: new Map() };
  })();
  faces.set(id, p);
  p.then((v) => faces.set(id, v), () => faces.delete(id));
  return p;
}

// Load everything needed to save text in these scripts.
export async function prepare(keys) {
  await Promise.all([...keys].flatMap((k) => [loadFace(k, false), loadFace(k, true)]));
}

// Split a line into runs of one script; spaces, digits and punctuation stay with their neighbours.
function runs(line, fallback) {
  const out = [];
  let cur = null;
  for (const ch of line) {
    const k = scriptOf(ch.codePointAt(0));
    if (!cur) cur = { key: k || null, text: '' };
    else if (k && cur.key && k !== cur.key) { out.push(cur); cur = { key: k, text: '' }; }
    if (k && !cur.key) cur.key = k;
    cur.text += ch;
  }
  if (cur) out.push(cur);
  for (const r of out) r.key ||= fallback;
  return out;
}

function shapeRun(face, text) {
  const buf = new hb.Buffer();
  buf.addText(text);
  buf.guessSegmentProperties();
  hb.shape(face.font, buf);
  return buf.getGlyphInfosAndPositions();
}

// Outline of one line of text as an SVG path (y pointing down, origin on the baseline),
// plus its width, both in points. Needs prepare() first.
export function linePath(line, key, bold, size) {
  let x = 0, d = '';
  for (const r of runs(line, key)) {
    const face = faces.get(r.key + (bold ? 700 : 400));
    if (!face || face instanceof Promise) throw new Error('Font not loaded');
    const k = size / face.upem;
    for (const g of shapeRun(face, r.text)) {
      let cmds = face.glyphs.get(g.codepoint);
      if (!cmds) { cmds = face.font.glyphToJson(g.codepoint); face.glyphs.set(g.codepoint, cmds); }
      const ox = x + (g.xOffset || 0), oy = g.yOffset || 0;
      const pt = (v, i) => `${((ox + v[i]) * k).toFixed(2)} ${(-(oy + v[i + 1]) * k).toFixed(2)}`;
      for (const c of cmds) {
        const v = c.values;
        d += c.type === 'M' ? `M${pt(v, 0)}` : c.type === 'L' ? `L${pt(v, 0)}`
          : c.type === 'Q' ? `Q${pt(v, 0)} ${pt(v, 2)}` : c.type === 'C' ? `C${pt(v, 0)} ${pt(v, 2)} ${pt(v, 4)}` : 'Z';
      }
      x += g.xAdvance || 0;
    }
  }
  const face = faces.get(key + (bold ? 700 : 400));
  return { d, width: (x * size) / (face?.upem || 1000) };
}

// Width in points if the shaper is ready, otherwise null.
export function lineWidth(line, key, bold, size) {
  if (!hb) return null;
  const all = runs(line, key).every((r) => { const f = faces.get(r.key + (bold ? 700 : 400)); return f && !(f instanceof Promise); });
  if (!all) return null;
  try { return linePath(line, key, bold, size).width; } catch { return null; }
}
