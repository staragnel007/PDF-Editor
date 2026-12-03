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
  sh: [C(0x36), C(0x37)], Sh: [C(0x37)], zh: [C(0x34), C(0x33)], ng: [C(0x19)],
  k: [C(0x15)], g: [C(0x17)], c: [C(0x15), C(0x1a)], j: [C(0x1c)], T: [C(0x1f)], D: [C(0x21)], N: [C(0x23)],
  t: [C(0x24), C(0x1f)], d: [C(0x26), C(0x21), C(0x21, NUKTA)], n: [C(0x28), C(0x23)], p: [C(0x2a)], f: [C(0x2b, NUKTA)],
  b: [C(0x2c)], m: [C(0x2e)], y: [C(0x2f)], r: [C(0x30), C(0x21, NUKTA)], R: [C(0x31)], l: [C(0x32), C(0x33)], L: [C(0x33)],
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
// Telugu, Kannada and Malayalam: nj is ఞ/ഞ, d can be the hard ட-type letter (വീട്), ng can be ങ്ങ.
const DRAV = {
  ...INDO,
  nj: [C(0x1e), C(0x28, VIRAMA, 0x1c)],
  d: [C(0x26), C(0x21), C(0x1f)],
  ng: [C(0x19), C(0x19, VIRAMA, 0x19), C(0x19, VIRAMA, 0x15)],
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
    vaadagai வாடகை vadagai வாடகை kaasu காசு panam பணம் velai வேலை ulle உள்ளே veliye வெளியே
    wow வாவ் ok ஓகே okay ஓகே hello ஹலோ hi ஹாய் bye பை sorry ஸாரி thanks தேங்க்ஸ் thank தேங்க் please ப்ளீஸ்
    super சூப்பர் phone போன் mobile மொபைல் school ஸ்கூல் college காலேஜ் office ஆபீஸ் bus பஸ் car கார் bike பைக்
    love லவ் happy ஹேப்பி birthday பர்த்டே party பார்ட்டி sir சார் madam மேடம் mam மேம் doctor டாக்டர் bank பேங்க்
    ticket டிக்கெட் time டைம் photo போட்டோ video வீடியோ computer கம்ப்யூட்டர் email இமெயில் address அட்ரஸ்
    number நம்பர் plan பிளான் meeting மீட்டிங் function பங்ஷன் friend பிரெண்ட் friends பிரெண்ட்ஸ் family பேமிலி
    tension டென்ஷன் problem ப்ராப்ளம் shop ஷாப் hotel ஹோட்டல் hospital ஹாஸ்பிடல் train ட்ரெயின் cinema சினிமா`,
  deva: `accha अच्छा achha अच्छा acha अच्छा kamra कमरा kitab किताब kitaab किताब papa पापा mama मामा
    nahi नहीं nahin नहीं haan हाँ aap आप tum तुम main मैं hum हम kaise कैसे kaisa कैसा theek ठीक thik ठीक
    dhanyavad धन्यवाद dhanyawad धन्यवाद shukriya शुक्रिया namaskar नमस्कार bharat भारत ram राम
    krishna कृष्ण shanti शांति rupaye रुपये rupay रुपये rupaya रुपया kiraya किराया kirayedar किरायेदार
    makaan मकान makan मकान pita पिता mata माता pati पति patni पत्नी beta बेटा beti बेटी sarkar सरकार
    desh देश pyar प्यार pyaar प्यार zindagi ज़िंदगी dil दिल mera मेरा meri मेरी tera तेरा hai है hain हैं
    ki की ka का ke के ko को se से mein में me में aur और ya या kya क्या hindi हिंदी pata पता patta पत्ता
    tarikh तारीख़ taareekh तारीख़ mahina महीना mahine महीने saal साल din दिन shri श्री shrimati श्रीमती
    wow वाव ok ओके okay ओके hello हेलो hi हाय bye बाय sorry सॉरी thanks थैंक्स thank थैंक please प्लीज़
    super सुपर phone फ़ोन mobile मोबाइल school स्कूल college कॉलेज office ऑफ़िस bus बस car कार bike बाइक
    love लव happy हैप्पी birthday बर्थडे party पार्टी sir सर madam मैडम doctor डॉक्टर bank बैंक ticket टिकट
    time टाइम photo फ़ोटो video वीडियो computer कंप्यूटर email ईमेल address एड्रेस number नंबर plan प्लान
    meeting मीटिंग friend फ्रेंड family फ़ैमिली tension टेंशन problem प्रॉब्लम hotel होटल hospital हॉस्पिटल train ट्रेन`,
};
// Everyday words for the other languages (written for PDFsLab).
WORDS.telu = `amma అమ్మ nanna నాన్న telugu తెలుగు ela ఎలా unnaru ఉన్నారు unnavu ఉన్నావు bagunnara బాగున్నారా bagunnava బాగున్నావా bagundi బాగుంది dhanyavadalu ధన్యవాదాలు namaskaram నమస్కారం illu ఇల్లు peru పేరు chala చాలా nenu నేను meeru మీరు nuvvu నువ్వు avunu అవును ledu లేదు emi ఏమి enti ఏంటి ekkada ఎక్కడ eppudu ఎప్పుడు enduku ఎందుకు hyderabad హైదరాబాద్ rendu రెండు okati ఒకటి roju రోజు nela నెల samvatsaram సంవత్సరం dabbu డబ్బు pani పని anna అన్న akka అక్క thammudu తమ్ముడు chelli చెల్లి sri శ్రీ garu గారు ooru ఊరు sare సరే pelli పెళ్లి puttinaroju పుట్టినరోజు adde అద్దె intlo ఇంట్లో mee మీ naa నా`;
WORDS.knda = `amma ಅಮ್ಮ appa ಅಪ್ಪ kannada ಕನ್ನಡ namaskara ನಮಸ್ಕಾರ hegiddira ಹೇಗಿದ್ದೀರಾ hegiddiya ಹೇಗಿದ್ದೀಯ dhanyavadagalu ಧನ್ಯವಾದಗಳು hesaru ಹೆಸರು mane ಮನೆ nanu ನಾನು naanu ನಾನು neevu ನೀವು neenu ನೀನು houdu ಹೌದು illa ಇಲ್ಲ bengaluru ಬೆಂಗಳೂರು oota ಊಟ eshtu ಎಷ್ಟು elli ಎಲ್ಲಿ yenu ಏನು enu ಏನು yaake ಯಾಕೆ yavaga ಯಾವಾಗ chennagide ಚೆನ್ನಾಗಿದೆ chennagiddini ಚೆನ್ನಾಗಿದ್ದೀನಿ beku ಬೇಕು beda ಬೇಡ hana ಹಣ kelasa ಕೆಲಸ dina ದಿನ tingalu ತಿಂಗಳು varsha ವರ್ಷ baadige ಬಾಡಿಗೆ sri ಶ್ರೀ avaru ಅವರು ooru ಊರು sari ಸರಿ mysuru ಮೈಸೂರು karnataka ಕರ್ನಾಟಕ`;
WORDS.mlym = `amma അമ്മ achan അച്ഛൻ acchan അച്ഛൻ malayalam മലയാളം namaskaram നമസ്കാരം sukham സുഖം sukhamano സുഖമാണോ enthu എന്ത് entha എന്താ nanni നന്ദി peru പേര് veedu വീട് njan ഞാൻ ningal നിങ്ങൾ nee നീ illa ഇല്ല undu ഉണ്ട് keralam കേരളം kerala കേരള avan അവൻ aval അവൾ evide എവിടെ eppol എപ്പോൾ enthinu എന്തിന് sheri ശരി pani പണി panam പണം divasam ദിവസം masam മാസം varsham വർഷം kochi കൊച്ചി thiruvananthapuram തിരുവനന്തപുരം chetta ചേട്ടാ chechi ചേച്ചി vadaka വാടക sri ശ്രീ alle അല്ലേ venam വേണം venda വേണ്ട`;
WORDS.gujr = `kem કેમ cho છો chho છો gujarat ગુજરાત gujarati ગુજરાતી majama મજામાં majaama મજામાં aabhar આભાર abhar આભાર naam નામ nam નામ ghar ઘર tame તમે hu હું mitra મિત્ર ha હા haa હા na ના shu શું kyare ક્યારે kya ક્યાં kyan ક્યાં aavjo આવજો avjo આવજો saru સારું chhe છે che છે nathi નથી bhai ભાઈ ben બેન mummy મમ્મી papa પપ્પા ahmedabad અમદાવાદ surat સુરત rupiya રૂપિયા bhadu ભાડું divas દિવસ mahino મહિનો varsh વર્ષ shri શ્રી`;
WORDS.guru = `ghar ਘਰ punjab ਪੰਜਾਬ punjabi ਪੰਜਾਬੀ sat ਸਤ sri ਸ੍ਰੀ akal ਅਕਾਲ ki ਕੀ haal ਹਾਲ tusi ਤੁਸੀਂ tussi ਤੁਸੀਂ main ਮੈਂ mai ਮੈਂ naam ਨਾਮ dhanvad ਧੰਨਵਾਦ dhanwad ਧੰਨਵਾਦ pind ਪਿੰਡ paani ਪਾਣੀ pani ਪਾਣੀ haan ਹਾਂ nahi ਨਹੀਂ kiddan ਕਿੱਦਾਂ theek ਠੀਕ thik ਠੀਕ ji ਜੀ veer ਵੀਰ bhain ਭੈਣ maa ਮਾਂ pita ਪਿਤਾ gurdwara ਗੁਰਦੁਆਰਾ waheguru ਵਾਹਿਗੁਰੂ amritsar ਅੰਮ੍ਰਿਤਸਰ ludhiana ਲੁਧਿਆਣਾ kiraya ਕਿਰਾਇਆ mahina ਮਹੀਨਾ saal ਸਾਲ din ਦਿਨ kithe ਕਿੱਥੇ kyon ਕਿਉਂ`;
WORDS.orya = `odisha ଓଡ଼ିଶା odia ଓଡ଼ିଆ namaskar ନମସ୍କାର ghara ଘର ghar ଘର mu ମୁଁ tume ତୁମେ apana ଆପଣ dhanyabad ଧନ୍ୟବାଦ bhala ଭଲ pani ପାଣି naa ନାଁ kana କଣ kemiti କେମିତି achi ଅଛି nahin ନାହିଁ maa ମା bapa ବାପା bhai ଭାଇ bhauni ଭଉଣୀ bhubaneswar ଭୁବନେଶ୍ୱର cuttack କଟକ puri ପୁରୀ jagannath ଜଗନ୍ନାଥ tanka ଟଙ୍କା dina ଦିନ masa ମାସ barsa ବର୍ଷ bhada ଭଡ଼ା shri ଶ୍ରୀ`;
WORDS.mr = `namaskar नमस्कार aai आई baba बाबा ghar घर maharashtra महाराष्ट्र kasa कसा kashi कशी kase कसे aahe आहे ahe आहे aahes आहेस dhanyavad धन्यवाद mumbai मुंबई pune पुणे shala शाळा naav नाव nav नाव mi मी tumhi तुम्ही tu तू kay काय kuthe कुठे kevha केव्हा ka का ho हो nahi नाही barobar बरोबर chan छान mitra मित्र paise पैसे bhade भाडे mahina महिना varsha वर्ष divas दिवस shri श्री sau सौ marathi मराठी kadhi कधी aani आणि ani आणि pan पण bhau भाऊ tai ताई dada दादा`;
WORDS.beng = `kolkata কলকাতা dhonnobad ধন্যবাদ dhanyabad ধন্যবাদ`;
WORDS.deva += ` behen बहन bahan बहन`;
WORDS.taml += ` sapteengala சாப்டீங்களா saapteengala சாப்டீங்களா thangachi தங்கச்சி thangachchi தங்கச்சி`;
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

const tableFor = (script) => (script === 'taml' ? TAMIL : DRAVIDIAN.has(script) ? DRAV : INDO);

// Split a typed word into vowel and consonant pieces.
function parse(word, script) {
  const table = tableFor(script);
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
  const table = tableFor(script);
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
      let list = table[t.k].map((c) => ({ cons: c, rare: c.includes(NUKTA) && t.k !== 'z' && t.k !== 'f' }));
      if (script === 'orya' && t.k === 'y') list = [{ cons: C(0x5f) }, ...list]; // Odia writes y as ୟ
      if (script === 'beng' && t.k === 'y') list = prev?.type === 'v' ? [{ cons: C(0x5f) }, ...list] : [...list, { cons: C(0x5f) }]; // মেয়ে
      // Two consonants typed together often still have the vowel between them in writing
      // (ladka → लड़का, mulga → मुलगा), so offer that too.
      if (script !== 'taml' && next?.type === 'c') list = [...list, ...list.filter((o) => o.cons).map((o) => ({ ...o, nojoin: true }))];
      if (script === 'taml') {
        // Tamil words never start with ட, and "nr" is written ன்ற (நன்றி).
        if (!prev && /^(t|d)$/.test(t.k)) list = [{ cons: C(0x24) }, { cons: C(0x1f) }];
        if (t.k === 'r' && prev?.k === 'n') list = [{ cons: C(0x31) }, { cons: C(0x30) }];
        // Between vowels k, t, th, p, ch are often written doubled (வீட்டு, புத்தகம்).
        if (prev?.type === 'v' && next?.type === 'v' && /^(k|t|th|p|ch|s|d|dh)$/.test(t.k)) {
          const c0 = list[0].cons;
          if (c0.length === 1) list = [...list, { cons: C(c0[0], VIRAMA, c0[0]) }];
        }
      } else if (script === 'mlym' && /^(t|r)$/.test(t.k)) {
        // Malayalam typing: t is usually ട (കുട്ടി), r can be ര or റ (മുറി).
        list = t.k === 't' ? [{ cons: C(0x1f) }, { cons: C(0x24) }] : [{ cons: C(0x30) }, { cons: C(0x31) }];
      } else if (drav && /^(th|dh)$/.test(t.k)) {
        // Telugu, Kannada and Malayalam typists write th/dh for the plain dental letters (తమ్ముడు).
        list = t.k === 'th' ? [{ cons: C(0x24) }, { cons: C(0x25) }] : [{ cons: C(0x26) }, { cons: C(0x27) }];
      }
      const end = !next || next.type === 'x';
      // ng: the nasal dot plus g (बंगला, ಬೆಂಗಳೂರು), or ङ before another consonant (রং).
      if (script !== 'taml' && t.k === 'ng') return next?.type === 'c' ? [{ anus: true }, { anus: true, cons: C(0x17) }, ...list] : [{ anus: true, cons: C(0x17) }, ...list, { anus: true }];
      if (drav && script !== 'taml' && t.k === 'm' && end) return [{ anus: true }, ...list];
      // Telugu and Kannada write n/m before a consonant as the nasal dot (కొండ, ಕೊಂಡ).
      if ((script === 'telu' || script === 'knda') && /^[nm]$/.test(t.k) && prev && next?.type === 'c' && !/^(y|r|v|w|h|n|m)$/.test(next.k)) return [{ anus: true }, ...list];
      // A final n after a vowel is often just nasal (मैं, हैं, ਤੁਸੀਂ).
      if (!drav && t.k === 'n' && end && prev?.type === 'v') return [...list, { anus: true }];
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
      const long = script === 'taml' ? /^a([a-z])\1a$/i.test(tokens.map((x) => x.k || x.v || '').join('')) : !drav && script !== 'orya';
      return long ? [{ v: 'aa' }, { v: 'a' }] : [{ v: 'a' }, { v: 'aa' }];
    }
    if (drav && (v === 'ee_' || v === 'o_')) return [{ v }, { v: v === 'ee_' ? 'e' : 'o' }];
    if (/^(deva|gujr|guru)$/.test(script) && v === 'i' && afterCons && last) return [{ v: 'ii' }, { v: 'i' }]; // हिंदी, પાણી
    // People type one letter for short and long vowels (nam → নাম, chala → చాలా); the word list picks.
    if (v === 'a') return [{ v: 'a' }, { v: 'aa' }];
    if (v === 'i') return [{ v: 'i' }, { v: 'ii' }];
    if (v === 'u') return script === 'mlym' && afterCons && last ? [{ v: 'u' }, { virama: true }, { v: 'uu' }] : [{ v: 'u' }, { v: 'uu' }];
    // Bengali and Odia typists often write o for the built-in vowel (jol → জল).
    if ((script === 'beng' || script === 'orya') && v === 'o' && afterCons) return [{ v: 'o' }, { v: 'a' }];
    // "ai"/"au" can also be two vowels (bhai → भाई, gaon → गाँव).
    if (v === 'ai') return [{ v: 'ai' }, { v: 'aa', then: 'ii' }, { v: 'a', then: 'i' }];
    if (v === 'au') return [{ v: 'au' }, { v: 'aa', then: 'u' }];
    return [{ v }];
  });
}

function render(tokens, picks, script) {
  const drav = DRAVIDIAN.has(script);
  let out = '', prevCons = false, prevJoin = true, prevOff = null, prevStart = 0;
  tokens.forEach((t, i) => {
    const c = picks[i];
    if (c.lit != null) {
      if (prevCons && drav) out += ch(script, VIRAMA);
      out += c.lit; prevCons = false; return;
    }
    if (c.anus) {
      out += ch(script, script === 'guru' ? 0x70 : ANUSVARA); prevCons = false;
      if (!c.cons) return;
    }
    if (c.virama) { out += ch(script, VIRAMA); prevCons = false; return; }
    if (c.cons) {
      if (prevCons && prevJoin) {
        if (script === 'guru') {
          // Punjabi rarely joins letters: a doubled letter takes ੱ (or ੰ for m/n), r/h/v go
          // underneath with the ੍ sign, and anything else is simply written side by side.
          if (prevOff === c.cons[0] && c.cons.length === 1) {
            out = out.slice(0, prevStart) + ch(script, prevOff === 0x2e || prevOff === 0x28 ? 0x70 : 0x71);
          } else if ([0x30, 0x39, 0x35].includes(c.cons[0])) out += ch(script, VIRAMA);
        } else out += ch(script, VIRAMA);
      }
      prevStart = out.length;
      for (const o of c.cons) out += o === NUKTA ? (script === 'taml' ? '' : ch(script, o)) : ch(script, o);
      prevCons = true; prevJoin = !c.nojoin; prevOff = c.cons.length === 1 ? c.cons[0] : null; return;
    }
    const [ind, sign] = VOWELS[c.v];
    if (prevCons) { if (sign != null) out += ch(script, sign); }
    else out += ch(script, ind);
    if (c.then) out += ch(script, VOWELS[c.then][0]);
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

// Word lists, most common words first, loaded on demand so suggestions that are real words come first.
const BASE_URL = new URL('../', import.meta.url).href;
const lists = {};
const norm = (w) => w.normalize('NFC');
// Only Hindi, Bengali and Tamil have a list (wordfreq, CC BY-SA 4.0); the other languages use
// the spelling rules and the common words above.
const WORD_LISTS = { deva: 'deva-wordfreq', beng: 'beng-wordfreq', taml: 'taml-wordfreq' };
export function loadWords(lang) {
  if (!WORD_LISTS[lang]) return Promise.resolve(null);
  lists[lang] ??= fetch(`${BASE_URL}vendor/words/${WORD_LISTS[lang]}.txt`).then((r) => (r.ok ? r.text() : '')).then((text) => {
    const lines = text.split('\n');
    const ranked = +(lines[0].match(/^#(\d+)/)?.[1] || 0);
    const map = new Map();
    for (let k = 1; k < lines.length; k++) if (lines[k]) map.set(norm(lines[k]), k <= ranked ? k : ranked + 50000);
    lists[lang] = map;
    return map;
  }).catch(() => { lists[lang] = new Map(); return lists[lang]; });
  return lists[lang] instanceof Map ? Promise.resolve(lists[lang]) : lists[lang];
}
const wordsReady = (lang) => (lists[lang] instanceof Map ? lists[lang] : null);

// Every spelling that changes up to `maxCost` ambiguous letters from the best guess.
function variants(opts, maxCost, cap) {
  const out = [];
  const amb = opts.map((o, i) => (o.length > 1 ? i : -1)).filter((i) => i >= 0);
  const pick = opts.map(() => 0);
  const walk = (from, cost) => {
    if (out.length >= cap) return;
    const picks = pick.map((p, i) => opts[i][p]);
    out.push({ picks, cost, rare: picks.some((c, i) => c.rare || (i === 0 && pick[0] > 0)) });
    if (cost === maxCost) return;
    for (let a = from; a < amb.length; a++) {
      const i = amb[a];
      for (let j = 1; j < opts[i].length; j++) { pick[i] = j; walk(a + 1, cost + 1); pick[i] = 0; }
    }
  };
  walk(0, 0);
  return out;
}

// Up to `max` spellings of a typed word in the language, best first.
export function suggest(word, lang, max = 5) {
  const script = LANGS[lang]?.script || lang;
  if (!BASES[script] || !/[A-Za-z]/.test(word)) return [];
  // "Appa" at the start of a sentence means appa; capitals inside a word mean a different letter (T, D, N, L, R).
  const w = /^[A-Z][a-z]*$|^[A-Z]{2,}$/.test(word) ? word.toLowerCase() : word;
  // A final y after a consonant sounds like i (sorry, happy).
  const tokens = parse(w.replace(/([b-df-hj-np-tv-xz])y$/i, '$1i'), script);
  const opts = choices(tokens, script);
  const all = variants(opts, tokens.length > 8 ? 3 : 4, 4000)
    .map((v) => ({ text: norm(render(tokens, v.picks, script)), cost: v.cost, rare: v.rare }));
  const known = DICT[lang]?.[w.toLowerCase()];
  const words = wordsReady(lang);
  // Real words first: common ones, and those closest to the typed spelling.
  const hits = [];
  if (words) {
    const seen = new Set();
    for (const v of all) {
      const r = words.get(v.text);
      if (r != null && !seen.has(v.text)) { seen.add(v.text); hits.push({ ...v, score: Math.log(r + 1) + 1.5 * v.cost }); }
    }
    hits.sort((a, b) => a.score - b.score);
  }
  const out = [...(known ? [known] : []), ...hits.map((h) => h.text), all[0].text];
  // Then the closest other spellings, one change at a time, word endings first (the commonest doubt);
  // unusual letters (ड़, a long first vowel) only show up when they make a real word.
  const singles = all.filter((v) => v.cost === 1 && !v.rare).reverse();
  for (const v of singles) { if (out.length >= max * 3) break; out.push(v.text); }
  return [...new Set(out)].filter(Boolean).slice(0, max);
}

// The script used for a language choice.
export const scriptOfLang = (lang) => LANGS[lang]?.script || lang;
