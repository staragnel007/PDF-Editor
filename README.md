# PDFs Lab

Live at **https://pdfslab.com**

A web app for editing PDFs in the browser. Upload a PDF, edit it, and download the result. Everything runs on your device, so files are never uploaded to a server.

## Features

- **Upload**: click to browse, or drag and drop a PDF anywhere on the page
- **Edit existing text**: click any text already in the PDF and a small **Edit PDF Text** popup opens. It shows the detected font and size, whether it's an exact or closest match, and lets you change the font, bold/italic, size and colour, with a live preview on the page. Hover over text to see its font, or press & hold it to drag it. The app detects the original font (e.g. `Arial-BoldMT`), size and colour, uses the closest matching font, and keeps the background colour. If the edited text gets longer or shorter, the rest of the line moves with it. Click edited text again at any time to keep editing it. Numbers such as `2,000.00` stay right-aligned, so they grow to the left and stay inside their column.
- **Checkboxes**: the Checkbox tool (X) finds the checkboxes in a PDF: form checkbox fields, small boxes drawn on the page and box symbols such as ☐ ☑ ☒. Tap a box to put an X (or ✓) in it; tap a marked box to clear it. Form checkboxes stay working form fields.
- **Phones and tablets**: the page opens fitted to the screen width. Pinch with two fingers to zoom, drag with two fingers to move the page (with any tool), and tap the zoom percentage to fit the width again.
- **Indian languages**: Hindi, Marathi, Bengali, Assamese, Punjabi (Gurmukhi), Gujarati, Odia, Tamil, Telugu, Kannada and Malayalam. When you click Indian-language text, the popup shows the language and the font found in the PDF (for example Mangal, Nirmala UI or Noto Sans Devanagari), and your edit uses the matching Noto Sans font. You can also type these languages with **Add text**; the right font is picked automatically. Many PDFs store Indian-language words as shapes plus a hidden *ActualText* label with the real words; the app reads that label so you get the correct letters to edit. The ₹ sign works in any text.
- **Type Indian languages with English letters**: in the edit box, type `appa` and press space to get அப்பா (or नमस्ते, నమస్కారం …). The language is picked from the PDF and can be changed from the keyboard menu. Suggestions come from spelling rules and everyday-word lists written for PDFsLab, plus wordfreq word lists for Hindi, Bengali and Tamil (CC BY-SA 4.0, kept as separate files in `vendor/words/`, downloaded only when that language is used).
- **Licences**: every third-party component and its licence is listed at [pdfslab.com/licenses](https://pdfslab.com/licenses/).
- **Move text**: in Edit text, drag any text, original or edited, to move it. Or select it and use the arrow keys or the **Move** buttons to nudge it by 1pt (hold Shift for 10pt).
- **Add text**: click anywhere to type, with a choice of font, size and colour. Click it again with Add text or Edit text, or double-click it with Select, to change it later.
- **Lines**: click **Line** to open a dropdown and pick Solid, Dashed, Dotted, Long dash or Dash-dot, with a thickness slider, quick sizes, colours and a live preview. Then draw straight lines. They snap to horizontal or vertical, and Shift snaps to 45°. Click a line already in the PDF to copy its exact style (width, colour, dash pattern).
- **Underlines and borders are kept**: when you edit text that sits on a line, a table border or a dotted fill-in line, the line is redrawn over the patch instead of being whited out.
- **Preview tab**: see the final PDF, built exactly as it will be downloaded, before you download it.
- **Draw / sign**: draw freehand with a mouse, pen or finger
- **Highlight**: drag to highlight an area
- **White-out**: cover existing content with a white box
- **Box**: draw an outlined rectangle
- **Insert image**: add a PNG, JPG or other image, such as a signature or logo
- **Select, move, resize and delete** any edit you've added
- **Rotate or delete pages**
- **Undo / redo** and zoom
- **Download** the edited PDF (`yourfile-edited.pdf`)

### Keyboard shortcuts

| Key | Action |
| --- | --- |
| `E` | Edit existing text |
| `L` | Line |
| `V` `T` `D` `H` `W` `R` | Select, Add text, Draw, Highlight, White-out, Box |
| `I` | Insert image |
| `Delete` / `Backspace` | Delete the selected item |
| Arrow keys | Move the selected item 1pt (Shift: 10pt) |
| `Ctrl+Z` / `Ctrl+Y` | Undo / redo |
| `Ctrl+Enter` | Finish typing text |
| `Ctrl+S` | Download PDF |
| `Esc` | Back to Select |

## Running it

The app is a static site with no build step. Run the included server (Node 18+):

```bash
npm start
# then open http://localhost:3000
```

Any static file server works too, e.g. `python3 -m http.server 8000`.

Opening `index.html` directly from disk (`file://`) won't work, because browsers block the module scripts that the app uses.

### Hosting on Railway

The repo includes a tiny dependency-free Node server (`server.js`) and a `package.json` with a `start` script, so Railway detects and runs it automatically.

1. In Railway, click **New Project → Deploy from GitHub repo** and pick this repository.
2. Once the first deploy finishes, open the service's **Settings → Networking** and click **Generate Domain** to get a public URL.
3. Optional: in **Settings → Deploy**, set the **Healthcheck Path** to `/health`.

The server listens on the `PORT` Railway provides, serves only the app's files, gzips text files, and makes sure visitors always load the latest version after a deploy. Locally: `npm start`, then open http://localhost:3000.

### Task pages

Pages like `/edit-pdf-text/` and `/sign-pdf/` help people find the site from search. Each one is generated from `index.html`, so it includes the full editor, and it opens with its own tool already selected. To change them:

There is also one page per Indian language (`/edit-tamil-pdf/`, `/edit-hindi-pdf/`, …). Each has its own sample document, typing examples and fonts, and presets English-letter typing to that language.

1. Edit the content in `pages/pages.js`, or the shared design in `index.html`.
2. Run `npm run build:pages`. This rebuilds the pages, adds their links to the home page and updates `sitemap.xml`.

### Founders admin page

Visit `/admin` and sign in with the password set in the `ADMIN_PASSWORD` variable on Railway. If that variable isn't set, the admin page stays switched off. The dashboard shows:

- Visitors, visits, PDFs opened, previews and downloads per day, with a chart and table
- Which tools people use
- Site health: uptime, memory, storage and version
- Feedback sent from the site, and errors that happened in visitors' browsers

Stats are saved to `stats.json` on the Railway volume (`RAILWAY_VOLUME_MOUNT_PATH`), or in `DATA_DIR` if that's set. Days are counted in `STATS_TIMEZONE`, which defaults to Asia/Kolkata. Only anonymous counts are collected, never anything from a PDF. Browsers that send Do Not Track are not counted.

### Publishing on GitHub Pages

1. On GitHub, go to **Settings → Pages**.
2. Under **Build and deployment**, choose **Deploy from a branch**, then select `main` and `/ (root)`.
3. After a minute, the site is live at `https://<username>.github.io/<repo>/`.

## How it works

- [pdf.js](https://mozilla.github.io/pdf.js/) (Apache-2.0) renders the pages.
- [pdf-lib](https://pdf-lib.js.org/) (MIT) writes the edits into the PDF when you download it.
- Both libraries are vendored in `vendor/`, so the app works without a CDN.
- [HarfBuzz](https://harfbuzz.github.io/) (harfbuzzjs, MIT) joins Indian-script letters, vowel signs and conjuncts when saving, exactly as browsers do. The text is saved as letter outlines, so it looks the same in every PDF viewer. It and the [Noto Sans](https://fonts.google.com/noto) Indian-script fonts (SIL Open Font License, `vendor/fonts/noto/`) only download when Indian-language text is used.
- The landing page uses the [Archivo](https://fonts.google.com/specimen/Archivo) and [Caveat](https://fonts.google.com/specimen/Caveat) fonts (SIL Open Font License), self-hosted in `vendor/fonts/`.

Edits are stored in PDF coordinates. They stay in the right place when you zoom or rotate pages, and the downloaded file matches what you see on screen.

## Limitations

- English text uses the built-in PDF fonts (Helvetica, Times, Courier). Characters they don't have, other than ₹ and Indian scripts, are replaced with `?` in the downloaded file.
- Edited Indian-language text is saved as letter outlines, so it can't be selected or searched in the downloaded PDF. Italic isn't available for it.
- Some PDFs don't record Indian-language words properly (no *ActualText*). Then a few letters or spaces may be read back wrongly, and the popup asks you to check the text before applying. Old Hindi typing fonts such as Kruti Dev store English letters, so their text can't be read back and needs retyping.
- Edited text is redrawn with the closest built-in font (Helvetica/Arial, Times or Courier, in regular, bold or italic). It won't be the exact original font unless the PDF already uses one of these. The original text is covered over rather than removed from the file.
- Text has to be in the PDF as real text. Scanned pages are images, so their text can't be detected.
- Password-protected PDFs aren't supported.
