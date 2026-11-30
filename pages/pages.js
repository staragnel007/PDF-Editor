// Content for the task pages (pdfslab.com/<slug>/).
// Each page is generated from index.html by scripts/build-pages.js, so it carries the full
// editor; `tool` is selected automatically when a PDF is opened from that page.
//
// Keep answers honest and specific. These pages are what people land on from search.

module.exports = [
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
