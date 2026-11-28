# PDF Editor

A web app for editing PDFs in the browser. Upload a PDF, edit it, and download the result. Everything runs on your device, so files are never uploaded to a server.

## Features

- **Upload**: click to browse, or drag and drop a PDF anywhere on the page
- **Add text**: click anywhere to type, with a choice of font, size and colour. Double-click text to edit it later.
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
| `V` `T` `D` `H` `W` `R` | Select, Text, Draw, Highlight, White-out, Box |
| `I` | Insert image |
| `Delete` / `Backspace` | Delete the selected item |
| `Ctrl+Z` / `Ctrl+Y` | Undo / redo |
| `Ctrl+Enter` | Finish typing text |
| `Ctrl+S` | Download PDF |
| `Esc` | Back to Select |

## Running it

The app is a static site with no build step. Serve the folder with any web server:

```bash
python3 -m http.server 8000
# then open http://localhost:8000
```

Opening `index.html` directly from disk (`file://`) won't work, because browsers block the module scripts that the app uses.

### Publishing on GitHub Pages

1. On GitHub, go to **Settings → Pages**.
2. Under **Build and deployment**, choose **Deploy from a branch**, then select `main` and `/ (root)`.
3. After a minute, the site is live at `https://<username>.github.io/<repo>/`.

## How it works

- [pdf.js](https://mozilla.github.io/pdf.js/) (Apache-2.0) renders the pages.
- [pdf-lib](https://pdf-lib.js.org/) (MIT) writes the edits into the PDF when you download it.
- Both libraries are vendored in `vendor/`, so the app works without a CDN.

Edits are stored in PDF coordinates. They stay in the right place when you zoom or rotate pages, and the downloaded file matches what you see on screen.

## Limitations

- New text uses the built-in PDF fonts (Helvetica, Times, Courier). These only support Latin characters, so characters such as ₹ or Hindi script are replaced with `?` in the downloaded file.
- Existing text in the PDF can't be retyped directly. Use **White-out** to cover it, then add new text on top.
- Password-protected PDFs aren't supported.
