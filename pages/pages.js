// Content for the task pages (pdfslab.com/<slug>/).
// Each page is generated from index.html by scripts/build-pages.js, so it carries the full
// editor; `tool` is selected automatically when a PDF is opened from that page.
//
// Keep answers honest and specific. These pages are what people land on from search.

const tasks = [
  {
    slug: 'edit-pdf-text',
    tool: 'edittext',
    nav: 'Edit PDF text',
    blurb: 'Change words already in a PDF, in the original font and size.',
    title: 'Edit PDF Text Online Free: Change Words in Any PDF | PDFs Lab',
    description: 'Click any line in your PDF and type the change. PDFs Lab detects the original font and size so the fix blends in. Free, in your browser, never uploaded.',
    h1: 'Edit text in a PDF, free',
    lede: 'Click any line in your PDF and type the change. PDFs Lab reads the original font and size, so your fix blends in with the rest of the page.',
    sheet: `
            <div class="lp-sheet">
              <h3>Invoice #2026-117</h3>
              <div class="lp-m">Issued 14 November 2026</div>
              <p>Billed to: <b>Ravi Kumar</b>, 14 Lake View Road, <span class="lp-strike">Chenai</span><span class="lp-fix">Chennai</span> 600 018</p>
              <p>Design work for the <span class="lp-strike">Novmber</span><span class="lp-fix">November</span> newsletter.</p>
              <p>Amount due: <span class="lp-hl">₹15,500.00</span></p>
            </div>
            <div class="lp-callout lp-c1">click the line,<br/>type the fix
              <svg width="120" height="60" viewBox="0 0 120 60"><path d="M4 8c40 0 80 10 110 44M104 46l10 6 0-12"/></svg></div>
            <div class="lp-callout lp-c2">same font,<br/>same size
              <svg width="110" height="50" viewBox="0 0 110 50"><path d="M106 6C70 6 34 16 6 40M16 42l-10-2 4-9"/></svg></div>`,
    steps: [
      ['Open your PDF', 'Choose a file or drag it onto this page. It opens right here in your browser.'],
      ['Click the text to change', 'With Edit text selected, click any line. A box opens showing the detected font and size.'],
      ['Type, apply and download', 'Change the words and press Apply. Check the result in Preview, then download your PDF.'],
    ],
    why: [
      ['It edits the real text', 'Many free editors only let you type on top of the page. PDFs Lab replaces the words that are already there.'],
      ['Fonts are detected for you', 'The original font name and size are read from the file, and the closest matching font is used for your change.'],
      ['Columns stay tidy', 'Change an amount like 2,000.00 to 20,000.00 and it stays right-aligned in its column. Lines and borders under the text are kept.'],
    ],
    faq: [
      ['Can I edit text that’s already in the PDF?', 'Yes. Choose Edit text, click any line and type. The original words are covered and your new words are written in their place.'],
      ['Will my edit use the same font?', 'PDFs Lab detects the original font and size and uses the closest built-in font: Helvetica/Arial, Times or Courier, in regular, bold or italic. For common fonts the difference is hard to see. The exact original font usually can’t be reused, because PDFs only store the letters they already contain.'],
      ['Can I edit a scanned PDF?', 'Not with Edit text. A scanned page is a picture, so there’s no text to select. You can still use White-out and Add text to cover and rewrite parts of it.'],
      ['Is it free, and is my file uploaded?', 'It’s free with no account, and your file is never uploaded. Everything happens inside your browser.'],
    ],
  },
  {
    slug: 'sign-pdf',
    tool: 'draw',
    nav: 'Sign a PDF',
    blurb: 'Draw your signature with a finger or mouse, or add a photo of it.',
    title: 'Sign PDF Online Free: Draw or Add Your Signature | PDFs Lab',
    description: 'Sign a PDF in your browser for free. Draw your signature with a mouse, pen or finger, or place a photo of it on the line. Your file is never uploaded.',
    h1: 'Sign a PDF online, free',
    lede: 'Draw your signature with a mouse, pen or finger, or add a photo of it, and place it right on the line. No printing or scanning.',
    sheet: `
            <div class="lp-sheet">
              <h3>Rental agreement</h3>
              <div class="lp-m">Page 3 of 3</div>
              <p>Both parties agree to the terms set out above, with effect from <span class="lp-hl">1 December 2026</span>.</p>
              <p class="lp-signrow">Owner signature <span class="lp-dots"><span class="lp-sig">R. Kumar</span></span></p>
              <p class="lp-signrow">Tenant signature <span class="lp-dots"><span class="lp-sig">Priya S.</span></span></p>
            </div>
            <div class="lp-callout lp-c2">draw it with<br/>your finger
              <svg width="110" height="50" viewBox="0 0 110 50"><path d="M106 6C70 6 34 16 6 40M16 42l-10-2 4-9"/></svg></div>
            <div class="lp-callout lp-c3">right on<br/>the line
              <svg width="200" height="40" viewBox="0 0 200 40"><path d="M196 20C150 22 70 26 6 30M14 36l-8-6 8-5"/></svg></div>`,
    steps: [
      ['Open your PDF', 'Choose the document you need to sign. It opens here in your browser.'],
      ['Draw or add your signature', 'Draw is already selected: sign on the page with your mouse, pen or finger. Or use Image to place a photo of your signature.'],
      ['Place it and download', 'Move or resize the signature with Select so it sits on the line, then download the signed PDF.'],
    ],
    why: [
      ['Works with a finger', 'On a phone or tablet you can sign with your finger, just like on paper.'],
      ['Use your real signature', 'Take a photo of your signature on white paper and place it as an image. It can be moved and resized.'],
      ['Private by design', 'Signed documents often hold personal details. Your file is edited on your device and never uploaded.'],
    ],
    faq: [
      ['Is a drawn signature valid?', 'For many everyday documents, such as rental agreements, consent forms and internal approvals, a drawn or pasted signature is commonly accepted. Some documents, like certain government filings, need a certified digital signature (DSC) or Aadhaar eSign instead. If you’re unsure, check with whoever asked you to sign.'],
      ['How do I use a photo of my signature?', 'Sign on plain white paper, take a clear photo, and add it with the Image tool. Crop the photo close to the signature first for the best result.'],
      ['Can I sign on my phone?', 'Yes. Open pdfslab.com in your phone’s browser, choose your PDF and draw with your finger. No app is needed.'],
      ['Is my document uploaded?', 'No. The PDF is opened and signed inside your browser, and the signed copy is saved straight to your device.'],
    ],
  },
  {
    slug: 'white-out-pdf',
    tool: 'whiteout',
    nav: 'White out a PDF',
    blurb: 'Cover text or marks with a white box, then type over it.',
    title: 'White Out PDF Online Free: Cover and Replace Text | PDFs Lab',
    description: 'Cover text, marks or mistakes in a PDF with a white box, then type something new on top. Free, in your browser, and your file is never uploaded.',
    h1: 'White out part of a PDF',
    lede: 'Drag a white box over text, stamps or marks you don’t want, then type something new on top if you need to.',
    sheet: `
            <div class="lp-sheet">
              <h3>Application form</h3>
              <div class="lp-m">Section B</div>
              <p>Previous address: <span class="lp-wo"></span></p>
              <p>Phone: <span class="lp-wo lp-wo-s"></span><span class="lp-fix">98400 12345</span></p>
              <p>Preferred start date: <span class="lp-hl">1 December 2026</span></p>
            </div>
            <div class="lp-callout lp-c1">cover the<br/>old details
              <svg width="120" height="60" viewBox="0 0 120 60"><path d="M4 8c40 0 80 10 110 44M104 46l10 6 0-12"/></svg></div>
            <div class="lp-callout lp-c2">type the<br/>new ones
              <svg width="110" height="50" viewBox="0 0 110 50"><path d="M106 6C70 6 34 16 6 40M16 42l-10-2 4-9"/></svg></div>`,
    steps: [
      ['Open your PDF', 'Choose a file or drag it onto this page.'],
      ['Drag a white box', 'White-out is already selected. Drag over anything you want to hide. Resize or move the box with Select.'],
      ['Type on top and download', 'Use Add text to write something new in the space, then preview and download.'],
    ],
    why: [
      ['Quick and simple', 'One drag covers a word, a line or a whole block.'],
      ['Better for real text: Edit text', 'If the PDF has selectable text, Edit text replaces the words directly and matches the font, which usually looks neater.'],
      ['Private by design', 'Your file is edited on your device and never uploaded.'],
    ],
    faq: [
      ['Is whited-out text really removed?', 'No. The white box hides the text visually, but the original text can still be in the file, and someone could copy or extract it. Don’t use white-out to hide passwords, account numbers or other secrets. For that you need proper redaction, which removes the text itself.'],
      ['Can I type over the white box?', 'Yes. Choose Add text, click on the box and type. You can pick the font, size and colour.'],
      ['Does white-out work on scanned PDFs?', 'Yes. It covers any part of the page, including scanned images, stamps and handwriting.'],
      ['Is it free?', 'Yes. No account and no watermark, and your file never leaves your device.'],
    ],
  },
  {
    slug: 'add-line-to-pdf',
    tool: 'line',
    nav: 'Add lines to a PDF',
    blurb: 'Draw solid, dashed or dotted lines that match the page.',
    title: 'Add Lines to PDF Online: Dotted, Dashed or Solid | PDFs Lab',
    description: 'Draw straight solid, dashed, dotted or dash-dot lines on a PDF, or copy the exact style of a line already on the page. Free, in your browser, never uploaded.',
    h1: 'Add a dotted, dashed or straight line to a PDF',
    lede: 'Draw neat straight lines for forms, signatures and tables, or click a line already on the page to copy its exact style.',
    sheet: `
            <div class="lp-sheet">
              <h3>Registration form</h3>
              <div class="lp-m">Please fill in clearly</div>
              <p class="lp-signrow">Full name <span class="lp-dots lp-dots-w"></span></p>
              <p class="lp-signrow">Date of birth <span class="lp-dash lp-dots-w"></span></p>
              <p class="lp-signrow">Signature <span class="lp-solid lp-dots-w"></span></p>
            </div>
            <div class="lp-callout lp-c1">dotted, dashed<br/>or solid
              <svg width="120" height="60" viewBox="0 0 120 60"><path d="M4 8c40 0 80 10 110 44M104 46l10 6 0-12"/></svg></div>
            <div class="lp-callout lp-c3">copy a line’s<br/>exact style
              <svg width="200" height="40" viewBox="0 0 200 40"><path d="M196 20C150 22 70 26 6 30M14 36l-8-6 8-5"/></svg></div>`,
    steps: [
      ['Open your PDF', 'Choose a file or drag it onto this page.'],
      ['Pick a line style', 'Click Line to choose solid, dashed, dotted, long dash or dash-dot, plus thickness and colour. Or click a line already in your PDF to copy it.'],
      ['Drag to draw, then download', 'Lines snap to perfectly horizontal or vertical. Hold Shift for 45°. Then preview and download.'],
    ],
    why: [
      ['Matches the document', 'Click any existing line and new lines use its exact width, colour and dash pattern.'],
      ['Straight every time', 'Lines snap to horizontal and vertical, so form lines and table borders look neat.'],
      ['Easy to adjust', 'Drag either end to resize a line, or select it and change the style afterwards.'],
    ],
    faq: [
      ['How do I add a dotted line to a PDF?', 'Open the PDF, click Line, choose Dotted and the thickness you want, then drag across the page.'],
      ['Can I match a line that’s already in the PDF?', 'Yes. With the Line tool on, click an existing line. Its style is copied, and the next line you draw matches it.'],
      ['Will my edits erase the lines under the text?', 'No. When you edit text that sits on an underline, a dotted fill-in line or a table border, the line is redrawn so the page stays tidy.'],
      ['Is it free?', 'Yes, with no account. Your file is edited in your browser and never uploaded.'],
    ],
  },
  {
    slug: 'highlight-pdf',
    tool: 'highlight',
    nav: 'Highlight a PDF',
    blurb: 'Mark the important parts in yellow, like a real highlighter.',
    title: 'Highlight PDF Online Free: Mark Important Text | PDFs Lab',
    description: 'Highlight important parts of a PDF in yellow, like a real highlighter pen, and add notes or boxes. Free, in your browser, and your file is never uploaded.',
    h1: 'Highlight a PDF online, free',
    lede: 'Drag over the important parts to mark them in yellow, just like a highlighter pen, and add notes or boxes where you need them.',
    sheet: `
            <div class="lp-sheet">
              <h3>Lease terms</h3>
              <div class="lp-m">Clause 4: Payments</div>
              <p>The monthly rent of <span class="lp-hl">₹18,000</span> is due on the <span class="lp-hl">5th of each month</span>.</p>
              <p>A late fee of <span class="lp-hl">₹500</span> applies after a grace period of 7 days.</p>
              <p>The security deposit is refundable within 30 days of the end of the lease.</p>
            </div>
            <div class="lp-callout lp-c2">mark what<br/>matters
              <svg width="110" height="50" viewBox="0 0 110 50"><path d="M106 6C70 6 34 16 6 40M16 42l-10-2 4-9"/></svg></div>`,
    steps: [
      ['Open your PDF', 'Choose a file or drag it onto this page.'],
      ['Drag over the important parts', 'Highlight is already selected. Drag across text to mark it in yellow. The text underneath stays readable.'],
      ['Add notes and download', 'Use Add text for notes or Box to circle a section, then preview and download.'],
    ],
    why: [
      ['Looks like a real highlighter', 'The yellow blends with the page, so the text underneath stays dark and readable when printed.'],
      ['Add notes and boxes', 'Write comments next to the highlight, or draw a box around a whole section.'],
      ['Private by design', 'Your file is edited on your device and never uploaded.'],
    ],
    faq: [
      ['How do I highlight text in a PDF?', 'Open the PDF, make sure Highlight is selected, and drag across the text you want to mark.'],
      ['Can I remove a highlight?', 'Yes. Choose Select, click the highlight and press Delete, or use Undo.'],
      ['Will highlights print?', 'Yes. Highlights are saved into the PDF you download, so they show when printed or opened in any PDF reader.'],
      ['Is it free?', 'Yes, with no account and no watermark, and your file never leaves your device.'],
    ],
  },
];

// ---------- Indian-language pages (/edit-tamil-pdf/ and so on) ----------
// Each language has its own sample document, typing example and font names, so every page
// is genuinely about that language. `typeLang` presets English-letter typing for it.
const LANGS = [
  { key: 'tamil', typeLang: 'taml', name: 'Tamil', native: 'தமிழ்', editor: 'தமிழ் PDF எடிட்டர்',
    doc: ['வாடகை ஒப்பந்தம்', 'வாடகைதாரர் பெயர்:', 'கோவிந்தன்', 'முருகன்', ', சென்னை', 'மாத வாடகை:', '₹18,000', 'கையொப்பம்'],
    typing: [['amma', 'அம்மா'], ['vanakkam', 'வணக்கம்'], ['nanri', 'நன்றி']],
    fonts: 'Latha, Vijaya, Nirmala UI and Noto Sans Tamil', legacy: 'Bamini or TSCu',
    places: 'Chennai, Coimbatore, Madurai and across Tamil Nadu and Sri Lanka' },
  { key: 'hindi', typeLang: 'deva', name: 'Hindi', native: 'हिंदी', editor: 'हिंदी PDF एडिटर',
    doc: ['किरायानामा', 'किरायेदार का नाम:', 'प्रिया', 'प्रिया शर्मा', ', दिल्ली', 'मासिक किराया:', '₹18,000', 'हस्ताक्षर'],
    typing: [['namaste', 'नमस्ते'], ['kiraya', 'किराया'], ['dhanyavad', 'धन्यवाद']],
    fonts: 'Mangal, Kokila, Aparajita, Nirmala UI and Noto Sans Devanagari', legacy: 'Kruti Dev, DevLys or Chanakya',
    places: 'Delhi, Uttar Pradesh, Bihar, Rajasthan, Madhya Pradesh and across North India' },
  { key: 'telugu', typeLang: 'telu', name: 'Telugu', native: 'తెలుగు', editor: 'తెలుగు PDF ఎడిటర్',
    doc: ['అద్దె ఒప్పందం', 'అద్దెదారు పేరు:', 'రాము', 'రాము రెడ్డి', ', హైదరాబాద్', 'నెలసరి అద్దె:', '₹16,000', 'సంతకం'],
    typing: [['namaskaram', 'నమస్కారం'], ['amma', 'అమ్మ'], ['dhanyavadalu', 'ధన్యవాదాలు']],
    fonts: 'Gautami, Vani, Nirmala UI and Noto Sans Telugu', legacy: 'Anu or other older Telugu typing fonts',
    places: 'Andhra Pradesh and Telangana' },
  { key: 'kannada', typeLang: 'knda', name: 'Kannada', native: 'ಕನ್ನಡ', editor: 'ಕನ್ನಡ PDF ಎಡಿಟರ್',
    doc: ['ಬಾಡಿಗೆ ಒಪ್ಪಂದ', 'ಬಾಡಿಗೆದಾರರ ಹೆಸರು:', 'ಶ್ರೀನಿವಾಸ', 'ಶ್ರೀನಿವಾಸ ರಾವ್', ', ಬೆಂಗಳೂರು', 'ಮಾಸಿಕ ಬಾಡಿಗೆ:', '₹20,000', 'ಸಹಿ'],
    typing: [['namaskara', 'ನಮಸ್ಕಾರ'], ['kannada', 'ಕನ್ನಡ'], ['dhanyavadagalu', 'ಧನ್ಯವಾದಗಳು']],
    fonts: 'Tunga, Nirmala UI and Noto Sans Kannada', legacy: 'Nudi or Baraha (older versions)',
    places: 'Bengaluru, Mysuru and across Karnataka' },
  { key: 'malayalam', typeLang: 'mlym', name: 'Malayalam', native: 'മലയാളം', editor: 'മലയാളം PDF എഡിറ്റർ',
    doc: ['വാടക കരാർ', 'വാടകക്കാരന്റെ പേര്:', 'രാജു', 'രാജു മേനോൻ', ', കൊച്ചി', 'പ്രതിമാസ വാടക:', '₹15,000', 'ഒപ്പ്'],
    typing: [['namaskaram', 'നമസ്കാരം'], ['malayalam', 'മലയാളം'], ['nanni', 'നന്ദി']],
    fonts: 'Kartika, Nirmala UI and Noto Sans Malayalam', legacy: 'ML-TT Karthika or other ML-TT fonts',
    places: 'Kerala' },
  { key: 'marathi', typeLang: 'mr', name: 'Marathi', native: 'मराठी', editor: 'मराठी PDF एडिटर',
    doc: ['भाडेकरार', 'भाडेकरूचे नाव:', 'सुनील', 'सुनील पाटील', ', पुणे', 'मासिक भाडे:', '₹15,000', 'सही'],
    typing: [['namaskar', 'नमस्कार'], ['aai', 'आई'], ['dhanyavad', 'धन्यवाद']],
    fonts: 'Mangal, Kokila, Nirmala UI and Noto Sans Devanagari', legacy: 'Shivaji, Kruti Dev or DevLys',
    places: 'Mumbai, Pune and across Maharashtra' },
  { key: 'bengali', typeLang: 'beng', name: 'Bengali', native: 'বাংলা', editor: 'বাংলা PDF এডিটর',
    doc: ['ভাড়ার চুক্তি', 'ভাড়াটিয়ার নাম:', 'প্রিয়া', 'প্রিয়া দাস', ', কলকাতা', 'মাসিক ভাড়া:', '₹12,000', 'স্বাক্ষর'],
    typing: [['ami', 'আমি'], ['bhalo', 'ভালো'], ['kolkata', 'কলকাতা']],
    fonts: 'Vrinda, Shonar Bangla, Nirmala UI and Noto Sans Bengali', legacy: 'SutonnyMJ or other Bijoy fonts',
    places: 'West Bengal, Tripura and Bangladesh, and Assamese too' },
  { key: 'gujarati', typeLang: 'gujr', name: 'Gujarati', native: 'ગુજરાતી', editor: 'ગુજરાતી PDF એડિટર',
    doc: ['ભાડા કરાર', 'ભાડૂઆતનું નામ:', 'રમેશ', 'રમેશ પટેલ', ', અમદાવાદ', 'માસિક ભાડું:', '₹14,000', 'સહી'],
    typing: [['kem cho', 'કેમ છો'], ['aabhar', 'આભાર'], ['gujarat', 'ગુજરાત']],
    fonts: 'Shruti, Nirmala UI and Noto Sans Gujarati', legacy: 'older Gujarati typing fonts such as Gopika',
    places: 'Ahmedabad, Surat and across Gujarat' },
  { key: 'punjabi', typeLang: 'guru', name: 'Punjabi', native: 'ਪੰਜਾਬੀ', editor: 'ਪੰਜਾਬੀ PDF ਐਡੀਟਰ',
    doc: ['ਕਿਰਾਇਆ ਸਮਝੌਤਾ', 'ਕਿਰਾਏਦਾਰ ਦਾ ਨਾਮ:', 'ਹਰਪ੍ਰੀਤ', 'ਹਰਪ੍ਰੀਤ ਸਿੰਘ', ', ਲੁਧਿਆਣਾ', 'ਮਹੀਨਾਵਾਰ ਕਿਰਾਇਆ:', '₹10,000', 'ਦਸਤਖ਼ਤ'],
    typing: [['sat sri akal', 'ਸਤ ਸ੍ਰੀ ਅਕਾਲ'], ['punjab', 'ਪੰਜਾਬ'], ['dhanvad', 'ਧੰਨਵਾਦ']],
    fonts: 'Raavi, Nirmala UI and Noto Sans Gurmukhi', legacy: 'AnmolLipi or Gurbani Akhar',
    places: 'Punjab' },
  { key: 'odia', typeLang: 'orya', name: 'Odia', native: 'ଓଡ଼ିଆ', editor: 'ଓଡ଼ିଆ PDF ଏଡିଟର',
    doc: ['ଭଡ଼ା ଚୁକ୍ତି', 'ଭଡ଼ାଟିଆଙ୍କ ନାମ:', 'ସୁନୀଲ', 'ସୁନୀଲ ମହାନ୍ତି', ', ଭୁବନେଶ୍ୱର', 'ମାସିକ ଭଡ଼ା:', '₹9,000', 'ଦସ୍ତଖତ'],
    typing: [['namaskar', 'ନମସ୍କାର'], ['odisha', 'ଓଡ଼ିଶା'], ['dhanyabad', 'ଧନ୍ୟବାଦ']],
    fonts: 'Kalinga, Nirmala UI and Noto Sans Oriya', legacy: 'Akruti Oriya or other older typing fonts',
    places: 'Odisha' },
];

const langPages = LANGS.map((l) => {
  const [t, label, before, after, place, rentLabel, rent, sign] = l.doc;
  const ex = l.typing.map(([a, b]) => `${a} → ${b}`).join(', ');
  return {
    slug: `edit-${l.key}-pdf`,
    group: 'lang',
    tool: 'edittext',
    typeLang: l.typeLang,
    nav: `Edit ${l.name} PDF`,
    native: l.native,
    blurb: `Change ${l.name} text in a PDF, or type ${l.name} with English letters.`,
    title: `Edit ${l.name} PDF Online Free | ${l.editor} | PDFsLab`,
    description: `Edit ${l.name} text in any PDF for free. PDFsLab detects ${l.name} and its font, joins letters correctly, and lets you type ${l.name} in English letters (${l.typing[0][0]} → ${l.typing[0][1]}). Never uploaded.`,
    h1: `Edit ${l.name} PDF online, free`,
    h1Native: l.editor,
    lede: `Click any ${l.name} line in your PDF and change it. PDFsLab detects the language and the font, and you can type ${l.name} with English letters: ${ex}.`,
    sheet: `
            <div class="lp-sheet lp-sheet-indic">
              <h3>${t}</h3>
              <div class="lp-m">${l.native} · PDF</div>
              <p>${label} <span class="lp-strike">${before}</span><span class="lp-fix">${after}</span>${place}</p>
              <p>${rentLabel} <span class="lp-hl">${rent}</span></p>
              <p class="lp-signrow">${sign} <span class="lp-dots"><span class="lp-sig">${l.typing[0][1]}</span></span></p>
            </div>
            <div class="lp-callout lp-c1">${l.name} detected,<br/>font too
              <svg width="120" height="60" viewBox="0 0 120 60"><path d="M4 8c40 0 80 10 110 44M104 46l10 6 0-12"/></svg></div>
            <div class="lp-callout lp-c2">type “${l.typing[0][0]}”,<br/>get ${l.typing[0][1]}
              <svg width="110" height="50" viewBox="0 0 110 50"><path d="M106 6C70 6 34 16 6 40M16 42l-10-2 4-9"/></svg></div>`,
    steps: [
      ['Open your PDF', `Choose your ${l.name} PDF or drag it onto this page. It opens in your browser and is never uploaded.`],
      [`Click the ${l.name} text`, `Click any line. The box shows the language (${l.name}) and the font found in the PDF, such as ${l.fonts.split(',')[0]}.`],
      [`Type in ${l.name} and download`, `Type with your ${l.name} keyboard, or in English letters: ${ex}. Press space to accept a word, then Apply and download.`],
    ],
    why: [
      [`${l.name} letters join correctly`, `Vowel signs and joined letters are shaped with HarfBuzz, the same engine browsers use, so the saved PDF looks exactly like the screen.`],
      ['No Indian keyboard needed', `Type ${l.name} with English letters, like ${ex}. A few spellings are suggested as you type; press 1, 2 or 3 to pick one.`],
      [`Made for ${l.name} documents`, `Rental agreements, certificates, letters and forms from ${l.places}. The ₹ sign works too.`],
    ],
    faq: [
      [`Can I edit ${l.name} text that’s already in the PDF?`, `Yes. Choose Edit text and click a ${l.name} line. PDFsLab reads the words, shows the language and font, and saves your change with a matching ${l.name} font.`],
      [`Which ${l.name} fonts does it detect?`, `Unicode ${l.name} fonts such as ${l.fonts}. Your edit is written in Noto Sans ${l.name === 'Odia' ? 'Oriya' : l.name === 'Marathi' || l.name === 'Hindi' ? 'Devanagari' : l.name === 'Punjabi' ? 'Gurmukhi' : l.name}, a free font made for these letters, so vowel signs and joined letters come out right.`],
      [`How do I type ${l.name} without a ${l.name} keyboard?`, `Just type in English letters. For example: ${ex}. Press space to accept the suggested word, a number key to pick another spelling, or Esc to keep the English word.`],
      [`My PDF uses ${l.legacy}. Will it work?`, `Older typing fonts like these store English letters that only look like ${l.name}, so the words can’t be read back from the PDF. You can still cover the line with White-out and type it again in ${l.name}.`],
      [`Can I edit a scanned ${l.name} PDF?`, `A scanned page is a picture, so there’s no text to click. Use White-out to cover the part to change, then Add text to type the new words in ${l.name}.`],
      ['Is it free, and is my file uploaded?', 'It’s free with no account or watermark, and your file is never uploaded. Everything happens inside your browser.'],
    ],
  };
});

module.exports = [...tasks, ...langPages];
