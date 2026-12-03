// Reads the /ActualText labels from a page's content stream.
//
// PDFs made by Word, Chrome, LibreOffice and others store Indian-language words twice:
// as shaped glyphs (which often can't be turned back into the right letters) and as an
// /ActualText label holding the real words. pdf.js ignores those labels, so we read them
// here and match them, in order, to the marked-content sections pdf.js reports.

const { PDFName, PDFDict, PDFArray, PDFRawStream, PDFStream, decodePDFRawStream } = window.PDFLib;

const WS = new Set([0, 9, 10, 12, 13, 32]);
const DELIM = new Set([40, 41, 60, 62, 91, 93, 123, 125, 47, 37]);
const ESC = { 110: 10, 114: 13, 116: 9, 98: 8, 102: 12 };

// A tiny PDF content-stream reader: yields operands and operators.
function* tokens(b) {
  const n = b.length;
  let i = 0;
  while (i < n) {
    const c = b[i];
    if (WS.has(c)) { i++; continue; }
    if (c === 37) { while (i < n && b[i] !== 10 && b[i] !== 13) i++; continue; } // % comment
    if (c === 40) { // (literal string)
      const out = [];
      let depth = 1, j = i + 1;
      while (j < n) {
        const ch = b[j];
        if (ch === 92) {
          const e = b[++j];
          if (ESC[e] != null) { out.push(ESC[e]); j++; }
          else if (e >= 48 && e <= 55) { let v = 0, k = 0; while (k < 3 && b[j] >= 48 && b[j] <= 55) { v = v * 8 + b[j] - 48; j++; k++; } out.push(v & 255); }
          else if (e === 13) { j += b[j + 1] === 10 ? 2 : 1; }
          else if (e === 10) { j++; }
          else { out.push(e); j++; }
          continue;
        }
        if (ch === 40) depth++;
        else if (ch === 41 && --depth === 0) break;
        out.push(ch);
        j++;
      }
      i = j + 1;
      yield { t: 'str', v: Uint8Array.from(out) };
      continue;
    }
    if (c === 60 && b[i + 1] === 60) { i += 2; yield { t: '<<' }; continue; }
    if (c === 62 && b[i + 1] === 62) { i += 2; yield { t: '>>' }; continue; }
    if (c === 60) { // <hex string>
      let j = i + 1, hex = '';
      while (j < n && b[j] !== 62) { if (!WS.has(b[j])) hex += String.fromCharCode(b[j]); j++; }
      if (hex.length % 2) hex += '0';
      const v = new Uint8Array(hex.length / 2);
      for (let k = 0; k < v.length; k++) v[k] = parseInt(hex.substr(k * 2, 2), 16) || 0;
      i = j + 1;
      yield { t: 'str', v };
      continue;
    }
    if (c === 91 || c === 93) { i++; yield { t: c === 91 ? '[' : ']' }; continue; }
    if (c === 123 || c === 125 || c === 41 || c === 62) { i++; continue; }
    let j = i + (c === 47 ? 1 : 0);
    while (j < n && !WS.has(b[j]) && !DELIM.has(b[j])) j++;
    const word = String.fromCharCode(...b.subarray(c === 47 ? i + 1 : i, j));
    i = j;
    if (c === 47) { yield { t: 'name', v: word }; continue; }
    if (/^[+-]?(\d+\.?\d*|\.\d+)$/.test(word)) { yield { t: 'num', v: +word }; continue; }
    if (word === 'BI') { // inline image: skip its binary data up to "EI"
      let k = i;
      while (k < n - 1 && !(b[k] === 73 && b[k + 1] === 68 && WS.has(b[k + 2]) && WS.has(b[k - 1]))) k++;
      k += 3;
      while (k < n - 1 && !(WS.has(b[k - 1]) && b[k] === 69 && b[k + 1] === 73 && (k + 2 >= n || WS.has(b[k + 2]) || DELIM.has(b[k + 2])))) k++;
      i = k + 2;
      continue;
    }
    yield { t: 'op', v: word };
  }
}

const decodeText = (bytes) => {
  if (bytes[0] === 0xfe && bytes[1] === 0xff) {
    let s = '';
    for (let k = 2; k + 1 < bytes.length; k += 2) s += String.fromCharCode((bytes[k] << 8) | bytes[k + 1]);
    return s;
  }
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) return new TextDecoder().decode(bytes.subarray(3));
  return String.fromCharCode(...bytes);
};

function streamBytes(s) {
  if (s instanceof PDFRawStream) return decodePDFRawStream(s).decode();
  if (s instanceof PDFStream && s.getContents) return s.getContents();
  return new Uint8Array();
}

// In content order, one entry per marked-content section (BDC/BMC): its ActualText or null.
function collect(bytes, resources, out, depth) {
  const stack = [[]];
  const push = (v) => stack[stack.length - 1].push(v);
  for (const tk of tokens(bytes)) {
    switch (tk.t) {
      case '[': case '<<': stack.push([]); stack[stack.length - 1].kind = tk.t; break;
      case ']': { const a = stack.pop(); push({ arr: a }); break; }
      case '>>': { const a = stack.pop(); const d = {}; for (let k = 0; k + 1 < a.length; k += 2) if (a[k]?.t === 'name') d[a[k].v] = a[k + 1]; push({ dict: d }); break; }
      case 'op': {
        const ops = stack[0];
        stack.length = 1;
        if (tk.v === 'BMC') out.push(null);
        else if (tk.v === 'BDC') {
          const props = ops[ops.length - 1];
          let text = null;
          if (props?.dict) { const v = props.dict.ActualText; if (v?.t === 'str') text = decodeText(v.v); }
          else if (props?.t === 'name' && resources) {
            try {
              const d = resources.lookup(PDFName.of('Properties'), PDFDict)?.lookup(PDFName.of(props.v), PDFDict);
              const v = d?.lookup(PDFName.of('ActualText'));
              if (v) text = v.decodeText ? v.decodeText() : null;
            } catch { /* missing resource */ }
          }
          out.push(text);
        } else if (tk.v === 'Do' && depth < 8 && resources) {
          const name = ops[ops.length - 1];
          try {
            const x = resources.lookup(PDFName.of('XObject'), PDFDict)?.lookup(PDFName.of(name?.v));
            if (x && x.dict.get(PDFName.of('Subtype'))?.toString() === '/Form') {
              const res = x.dict.lookup(PDFName.of('Resources'), PDFDict) || resources;
              collect(streamBytes(x), res, out, depth + 1);
            }
          } catch { /* unreadable form */ }
        }
        stack[0] = [];
        break;
      }
      default: push(tk);
    }
  }
  return out;
}

const pageMarks = (page) => {
  const node = page.node;
  const contents = node.Contents();
  const parts = contents instanceof PDFArray
    ? contents.asArray().map((r) => node.context.lookup(r)) : [contents];
  const bytes = [];
  for (const s of parts) if (s) { bytes.push(streamBytes(s)); bytes.push(new Uint8Array([10])); }
  const all = new Uint8Array(bytes.reduce((a, b) => a + b.length, 0));
  let o = 0;
  for (const b of bytes) { all.set(b, o); o += b.length; }
  return collect(all, node.Resources(), [], 0);
};

// Replace the glyph text inside each ActualText section with the real words.
// `items` comes from getTextContent({ includeMarkedContent: true }).
// Returns plain text items, or null if the sections don't line up (then use pdf.js's text).
export function applyActualText(items, libPage) {
  let marks;
  try { marks = pageMarks(libPage); } catch (err) { console.warn('ActualText unavailable', err); return null; }
  if (!marks.some((m) => m != null)) return null;
  const out = [];
  const stack = [];
  let span = null, k = 0;
  const flush = () => {
    let its = span.items.filter((it) => it.transform && it.str !== '');
    span = null;
    // A space drawn at the start of a section but missing from its label stays a space.
    const lead = [];
    // (Only space-sized ones: pdf.js also reports some unnamed vowel signs as blanks.)
    const spaceLike = (it) => /^ $/.test(it.str) && it.width < 0.4 * Math.hypot(it.transform[2], it.transform[3]);
    if (!/^\s/.test(text)) while (its.length > 1 && spaceLike(its[0])) lead.push(its.shift());
    out.push(...lead);
    // pdf.js sometimes reports a section's only glyph later, as a blank in the next one;
    // keep the words and put them in front of whatever comes next.
    if (!its.length || its.every((it) => !it.str.trim())) { carry += text; return; }
    const [a, b0] = its[0].transform;
    const len = Math.hypot(a, b0) || 1;
    const u = [a / len, b0 / len];
    const along = (it) => it.transform[4] * u[0] + it.transform[5] * u[1];
    const first = its.reduce((m, it) => (along(it) < along(m) ? it : m));
    const end = Math.max(...its.map((it) => along(it) + (it.width || 0)));
    // Keep a space drawn at the very start of the section (pdf.js glues it to the next glyph).
    const before = /^\s/.test(its[0].str) && !/^\s/.test(text) ? ' ' : '';
    out.push({ ...first, str: before + carry + text, width: end - along(first), hasEOL: its[its.length - 1].hasEOL });
    carry = '';
  };
  let text = '', carry = '';
  for (const it of items) {
    if (it.type === 'beginMarkedContent' || it.type === 'beginMarkedContentProps') {
      const at = marks[k++];
      stack.push(at);
      if (!span && at != null) { span = { items: [], depth: stack.length }; text = at; }
      continue;
    }
    if (it.type === 'endMarkedContent') {
      if (span && stack.length === span.depth) flush();
      stack.pop();
      continue;
    }
    if (typeof it.str !== 'string') continue;
    if (span) span.items.push(it);
    else if (carry && it.str.trim()) { out.push({ ...it, str: carry + it.str }); carry = ''; }
    else out.push(it);
  }
  if (span) flush();
  return k === marks.length ? out : null;
}
