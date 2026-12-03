// Phonetic typing: turns a word typed in English letters into an Indian script,
// e.g. "appa" -> அப்பா (Tamil), "namaste" -> नमस्ते (Hindi).
//
// All nine scripts share one layout in Unicode (ka is always block start + 0x15, the
// "aa" vowel sign is always + 0x3E, and so on), so the rules work in Devanagari offsets
// and are then placed in the target script's block. Each word gives a few guesses,
// best first; letters that are ambiguous (t/T, n/N/ண/ன, l/ள/ழ, r/ற ...) give the others.

const VIRAMA = 0x4d, ANUSVARA = 0x02, NUKTA = 0x3c;

// Independent vowel, vowel sign
const VOWELS = {
  a: [0x05, null], aa: [0x06, 0x3e], i: [0x07, 0x3f], ii: [0x08, 0x40], u: [0x09, 0x41], uu: [0x0a, 0x42],
  e: [0x0f, 0x47], ee_: [0x0e, 0x46], ai: [0x10, 0x48], o: [0x13, 0x4b], o_: [0x12, 0x4a], au: [0x14, 0x4c],
};
// What each spelling means. Dravidian scripts have short and long e / o.
const VOWEL_SPELL = [
  ['aa', 'aa'], ['ai', 'ai'], ['au', 'au'], ['ou', 'au'], ['ee', 'ii'], ['ii', 'ii'], ['oo', 'uu'], ['uu', 'uu'],
  ['ae', 'E'], ['oa', 'O'], ['A', 'aa'], ['I', 'ii'], ['U', 'uu'], ['E', 'E'], ['O', 'O'],
  ['a', 'a'], ['i', 'i'], ['u', 'u'], ['e', 'e'], ['o', 'o'],
];

// Consonants for Hindi-style scripts: spelling -> list of choices (each a list of offsets).
const C = (...o) => o;
const INDO = {
  ksh: [C(0x15, VIRAMA, 0x37)], chh: [C(0x1b)], kh: [C(0x16)], gh: [C(0x18)], ch: [C(0x1a), C(0x1b)], jh: [C(0x1d)],
  Th: [C(0x20)], Dh: [C(0x22)], th: [C(0x25), C(0x20)], dh: [C(0x27), C(0x22)], ph: [C(0x2b)], bh: [C(0x2d)],
  sh: [C(0x36), C(0x37)], Sh: [C(0x37)], zh: [C(0x34), C(0x33)], ng: [C(0x19)], ny: [C(0x1e)],
  k: [C(0x15)], g: [C(0x17)], c: [C(0x15), C(0x1a)], j: [C(0x1c)], T: [C(0x1f)], D: [C(0x21)], N: [C(0x23)],
  t: [C(0x24), C(0x1f)], d: [C(0x26), C(0x21)], n: [C(0x28), C(0x23)], p: [C(0x2a)], f: [C(0x2b, NUKTA)],
  b: [C(0x2c)], m: [C(0x2e)], y: [C(0x2f)], r: [C(0x30)], R: [C(0x31)], l: [C(0x32), C(0x33)], L: [C(0x33)],
  v: [C(0x35)], w: [C(0x35)], S: [C(0x37)], s: [C(0x38), C(0x36)], h: [C(0x39)], z: [C(0x1c, NUKTA)],
  x: [C(0x15, VIRAMA, 0x38)], q: [C(0x15)],
};
// Tamil, the way people type it ("Tanglish").
const TAMIL = {
  ksh: [C(0x15, VIRAMA, 0x37)], chh: [C(0x1a)], kh: [C(0x15)], gh: [C(0x15)], ch: [C(0x1a)], jh: [C(0x1c)],
  Th: [C(0x24)], Dh: [C(0x24)], th: [C(0x24), C(0x1f)], dh: [C(0x24), C(0x1f)], ph: [C(0x2a)], bh: [C(0x2a)],
  sh: [C(0x37), C(0x1a)], Sh: [C(0x37)], zh: [C(0x34)], ng: [C(0x19, VIRAMA, 0x15), C(0x19)],
  nj: [C(0x1e, VIRAMA, 0x1a), C(0x1e)], ny: [C(0x1e)], tr: [C(0x31, VIRAMA, 0x31), C(0x1f, VIRAMA, 0x30)],
  k: [C(0x15)], g: [C(0x15)], c: [C(0x15), C(0x1a)], j: [C(0x1c)], T: [C(0x1f)], D: [C(0x1f)], N: [C(0x23)],
  t: [C(0x1f), C(0x24)], d: [C(0x1f), C(0x24)], n: null /* depends on position */, p: [C(0x2a)], f: [C(0x2a)],
  b: [C(0x2a)], m: [C(0x2e)], y: [C(0x2f)], r: [C(0x30), C(0x31)], R: [C(0x31)], l: [C(0x32), C(0x33), C(0x34)],
  L: [C(0x33)], v: [C(0x35)], w: [C(0x35)], S: [C(0x38)], s: [C(0x1a), C(0x38)], h: [C(0x39)],
  z: [C(0x34)], x: [C(0x15, VIRAMA, 0x38)], q: [C(0x15)],
};
const TAMIL_N = { start: C(0x28), dental: C(0x28), retro: C(0x23), other: C(0x29) };

// Letters a script doesn't have -> the nearest one it does.
const FALLBACK = {
  0x16: 0x15, 0x18: 0x17, 0x1b: 0x1a, 0x1d: 0x1c, 0x20: 0x1f, 0x22: 0x21, 0x25: 0x24, 0x27: 0x26,
  0x2b: 0x2a, 0x2d: 0x2c, 0x17: 0x15, 0x21: 0x1f, 0x26: 0x24, 0x2c: 0x2a, 0x29: 0x28, 0x31: 0x30,
  0x34: 0x33, 0x33: 0x32, 0x37: 0x36, 0x36: 0x38, 0x35: 0x2c, 0x19: 0x28, 0x1e: 0x28, 0x23: 0x28,
  0x0e: 0x0f, 0x12: 0x13, 0x46: 0x47, 0x4a: 0x4b,
};

// Common words whose spelling the rules can't guess (doubled letters, long vowels, ண/ற).
const WORDS = {
  taml: `vanakkam வணக்கம் nanri நன்றி anna அண்ணா thatha தாத்தா thaatha தாத்தா paati பாட்டி patti பாட்டி
    tamil தமிழ் thamizh தமிழ் tamizh தமிழ் thamil தமிழ் naan நான் nee நீ avan அவன் aval அவள் avar அவர்
    enna என்ன eppadi எப்படி iruku இருக்கு irukku இருக்கு irukeenga இருக்கீங்க illa இல்ல illai இல்லை sari சரி
    romba ரொம்ப nalla நல்ல nallaa நல்லா saapadu சாப்பாடு sapadu சாப்பாடு thanni தண்ணி thanneer தண்ணீர்
    veedu வீடு kovil கோவில் thangai தங்கை kadhal காதல் kaadhal காதல் uyir உயிர் madurai மதுரை kovai கோவை
    trichy திருச்சி ooru ஊர் peyar பெயர் per பேர் mugavari முகவரி thethi தேதி thedhi தேதி rubai ரூபாய்
    roobai ரூபாய் rupai ரூபாய் kaiyoppam கையொப்பம் manjal மஞ்சள் murugan முருகன் sivan சிவன்
    ganapathi கணபதி pillaiyar பிள்ளையார் mayil மயில் kadavul கடவுள் arul அருள் thiru திரு thirumathi திருமதி
    selvan செல்வன் selvi செல்வி magan மகன் magal மகள் vazhga வாழ்க vaazhga வாழ்க kalyanam கல்யாணம்
    piranthanaal பிறந்தநாள் pirandhanaal பிறந்தநாள் naal நாள் varudam வருடம் varusham வருஷம் maatham மாதம்
    madham மாதம் inru இன்று indru இன்று naalai நாளை netru நேற்று neram நேரம் kadai கடை palli பள்ளி
    pen பெண் ponnu பொண்ணு paiyan பையன் kuzhandhai குழந்தை kuzhanthai குழந்தை thai தாய் thandhai தந்தை
    vaadagai வாடகை vadagai வாடகை kaasu காசு panam பணம் velai வேலை ulle உள்ளே veliye வெளியே`,
  deva: `accha अच्छा achha अच्छा acha अच्छा kamra कमरा kitab किताब kitaab किताब papa पापा mama मामा
    nahi नहीं nahin नहीं haan हाँ aap आप tum तुम main मैं hum हम kaise कैसे kaisa कैसा theek ठीक thik ठीक
    dhanyavad धन्यवाद dhanyawad धन्यवाद shukriya शुक्रिया namaskar नमस्कार bharat भारत ram राम
    krishna कृष्ण shanti शांति rupaye रुपये rupay रुपये rupaya रुपया kiraya किराया kirayedar किरायेदार
    makaan मकान makan मकान pita पिता mata माता pati पति patni पत्नी beta बेटा beti बेटी sarkar सरकार
    desh देश pyar प्यार pyaar प्यार zindagi ज़िंदगी dil दिल mera मेरा meri मेरी tera तेरा hai है hain हैं
    ki की ka का ke के ko को se से mein में me में aur और ya या kya क्या hindi हिंदी pata पता patta पत्ता
    tarikh तारीख़ taareekh तारीख़ mahina महीना mahine महीने saal साल din दिन shri श्री shrimati श्रीमती`,
};
const DICT = {};
for (const [k, text] of Object.entries(WORDS)) {
  DICT[k] = {};
  const parts = text.trim().split(/\s+/);
  for (let i = 0; i + 1 < parts.length; i += 2) DICT[k][parts[i]] = parts[i + 1];
}

export const LANGS = {
  taml: { name: 'Tamil', native: 'தமிழ்', example: 'amma' },
  deva: { name: 'Hindi', native: 'हिन्दी', example: 'namaste' },
  mr: { name: 'Marathi', native: 'मराठी', example: 'namaskar', script: 'deva' },
  beng: { name: 'Bengali', native: 'বাংলা', example: 'ami' },
  gujr: { name: 'Gujarati', native: 'ગુજરાતી', example: 'kem cho' },
  guru: { name: 'Punjabi', native: 'ਪੰਜਾਬੀ', example: 'ghar' },
  orya: { name: 'Odia', native: 'ଓଡ଼ିଆ', example: 'ghara' },
  telu: { name: 'Telugu', native: 'తెలుగు', example: 'amma' },
  knda: { name: 'Kannada', native: 'ಕನ್ನಡ', example: 'amma' },
  mlym: { name: 'Malayalam', native: 'മലയാളം', example: 'amma' },
};
const BASES = { deva: 0x0900, beng: 0x0980, guru: 0x0a00, gujr: 0x0a80, orya: 0x0b00, taml: 0x0b80, telu: 0x0c00, knda: 0x0c80, mlym: 0x0d00 };
const DRAVIDIAN = new Set(['taml', 'telu', 'knda', 'mlym']);
const assigned = (cp) => /[\p{L}\p{M}\p{N}]/u.test(String.fromCodePoint(cp));

function ch(script, off) {
  const base = BASES[script];
  for (let o = off, n = 0; o != null && n < 4; o = FALLBACK[o], n++) if (assigned(base + o)) return String.fromCodePoint(base + o);
  return '';
}

// Split a typed word into vowel and consonant pieces.
function parse(word, script) {
  const table = script === 'taml' ? TAMIL : INDO;
  const keys = Object.keys(table).sort((a, b) => b.length - a.length);
  const out = [];
  for (let i = 0; i < word.length;) {
    const v = VOWEL_SPELL.find(([s]) => word.startsWith(s, i));
    if (v) { out.push({ type: 'v', v: v[1] }); i += v[0].length; continue; }
    let k = keys.find((s) => word.startsWith(s, i));
    if (!k) { const lower = word[i].toLowerCase(); k = table[lower] !== undefined ? lower : null; }
    if (k) { out.push({ type: 'c', k }); i += word.startsWith(k, i) ? k.length : 1; continue; }
    out.push({ type: 'x', s: word[i] }); i++;
  }
  return out;
}

// Choices for each piece; the first choice is the best guess.
function choices(tokens, script) {
  const table = script === 'taml' ? TAMIL : INDO;
  const drav = DRAVIDIAN.has(script);
  return tokens.map((t, i) => {
    const next = tokens[i + 1], prev = tokens[i - 1];
    if (t.type === 'x') return [{ lit: t.s }];
    if (t.type === 'c') {
      if (script === 'taml' && t.k === 'n') {
        const nk = next?.type === 'c' ? next.k : '';
        const pos = !prev || prev.type === 'x' ? 'start' : /^(th|dh)$/.test(nk) ? 'dental' : /^[tdTD]$/.test(nk) ? 'retro' : 'other';
        const first = TAMIL_N[pos];
        return [first, ...[TAMIL_N.start, TAMIL_N.other, TAMIL_N.retro].filter((c) => c !== first)].map((c) => ({ cons: c }));
      }
      let list = table[t.k].map((c) => ({ cons: c }));
      if (script === 'taml') {
        // Tamil words never start with ட, and "nr" is written ன்ற (நன்றி).
        if (!prev && /^(t|d)$/.test(t.k)) list = [{ cons: C(0x24) }, { cons: C(0x1f) }];
        if (t.k === 'r' && prev?.k === 'n') list = [{ cons: C(0x31) }, { cons: C(0x30) }];
      } else if (drav && /^(th|dh)$/.test(t.k)) {
        // Telugu, Kannada and Malayalam typists write th/dh for the plain dental letters (తమ్ముడు).
        list = t.k === 'th' ? [{ cons: C(0x24) }, { cons: C(0x25) }] : [{ cons: C(0x26) }, { cons: C(0x27) }];
      }
      // ng before another consonant, or n/m: often the nasal dot (रंग, বাংলা, ಬೆಂಗಳೂರು).
      if (script !== 'taml' && t.k === 'ng' && next?.type === 'c') return [{ anus: true }, ...list];
      if (drav && script !== 'taml' && t.k === 'm' && (!next || next.type === 'x')) return [{ anus: true }, ...list];
      // Hindi-style: n/m before another consonant is usually the nasal dot (हिंदी).
      if (!drav && (t.k === 'n' || t.k === 'm') && prev && next?.type === 'c' && !/^(y|r|v|w|h|n|m)$/.test(next.k)) {
        return t.k === 'n' ? [{ anus: true }, ...list] : [...list, { anus: true }];
      }
      return list;
    }
    // vowels
    let v = t.v;
    if (v === 'e') v = drav ? 'ee_' : 'e';
    else if (v === 'E') v = 'e';
    else if (v === 'o') v = drav ? 'o_' : 'o';
    else if (v === 'O') v = 'o';
    const afterCons = prev?.type === 'c';
    const last = !next || next.type === 'x';
    if (v === 'a' && afterCons && last) {
      // Word-final "a": Tamil and Hindi-style words usually end long (அப்பா, पापा); Telugu, Kannada, Malayalam short (అమ్మ).
      // In Tamil only kinship words like அம்மா, அப்பா, அக்கா end long.
      const long = script === 'taml' ? /^a([a-z])\1a$/i.test(tokens.map((x) => x.k || x.v || '').join('')) : !drav;
      return long ? [{ v: 'aa' }, { v: 'a' }] : [{ v: 'a' }, { v: 'aa' }];
    }
    if (drav && (v === 'ee_' || v === 'o_')) return [{ v }, { v: v === 'ee_' ? 'e' : 'o' }];
    if (/^(deva|gujr|guru)$/.test(script) && v === 'i' && afterCons && last) return [{ v: 'ii' }, { v: 'i' }]; // हिंदी, પાણી
    return [{ v }];
  });
}

function render(tokens, picks, script) {
  const drav = DRAVIDIAN.has(script);
  let out = '', prevCons = false;
  tokens.forEach((t, i) => {
    const c = picks[i];
    if (c.lit != null) {
      if (prevCons && drav) out += ch(script, VIRAMA);
      out += c.lit; prevCons = false; return;
    }
    if (c.anus) { out += ch(script, script === 'guru' ? 0x70 : ANUSVARA); prevCons = false; return; }
    if (c.cons) {
      if (prevCons) out += ch(script, VIRAMA);
      for (const o of c.cons) out += o === NUKTA ? (script === 'taml' ? '' : ch(script, o)) : ch(script, o);
      prevCons = true; return;
    }
    const [ind, sign] = VOWELS[c.v];
    if (prevCons) { if (sign != null) out += ch(script, sign); }
    else out += ch(script, ind);
    prevCons = false;
  });
  // A word ending in a consonant: Dravidian scripts show the vowel-killer mark (வணக்கம்);
  // Malayalam uses its special final letters instead (മലയാളം's ൻ ൽ ൾ ർ ൺ).
  if (prevCons && drav) {
    const lastCons = [...picks].reverse().find((c) => c.cons)?.cons;
    const chillu = script === 'mlym' && lastCons?.length === 1 && { 0x28: 0x7b, 0x32: 0x7d, 0x33: 0x7e, 0x30: 0x7c, 0x23: 0x7a }[lastCons[0]];
    out = chillu ? out.slice(0, -1) + ch(script, chillu) : out + ch(script, VIRAMA);
  }
  return out;
}

// Up to `max` spellings of a typed word in the language, best first.
export function suggest(word, lang, max = 5) {
  const script = LANGS[lang]?.script || lang;
  if (!BASES[script] || !/[A-Za-z]/.test(word)) return [];
  // "Appa" at the start of a sentence means appa; capitals inside a word mean a different letter (T, D, N, L, R).
  const w = /^[A-Z][a-z]*$|^[A-Z]{2,}$/.test(word) ? word.toLowerCase() : word;
  const tokens = parse(w, script);
  const opts = choices(tokens, script);
  const base = opts.map(() => 0);
  const known = DICT[lang]?.[w.toLowerCase()];
  const out = [...(known ? [known] : []), render(tokens, opts.map((o) => o[0]), script)];
  // Then change one ambiguous letter at a time, last letters first (endings are the commonest doubt).
  for (let i = opts.length - 1; i >= 0 && out.length < max * 2; i--) {
    for (let j = 1; j < opts[i].length; j++) {
      const picks = base.map((b, k) => opts[k][k === i ? j : b]);
      out.push(render(tokens, picks, script));
    }
  }
  return [...new Set(out)].filter(Boolean).slice(0, max);
}

// The script used for a language choice.
export const scriptOfLang = (lang) => LANGS[lang]?.script || lang;
