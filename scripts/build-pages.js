#!/usr/bin/env node
// Builds the task pages (e.g. /edit-pdf-text/) from index.html and pages/pages.js,
// adds the task links to the home page, and writes sitemap.xml.
//
//   npm run build:pages
//
// Edit index.html (shared design and editor) or pages/pages.js (page content), then run
// this again. The generated <slug>/index.html files should not be edited by hand.

const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const SITE = 'https://pdfslab.com';
const pages = require('../pages/pages.js');
const tasks = pages.filter((p) => p.group !== 'lang');
const langs = pages.filter((p) => p.group === 'lang');
// Language codes for the native-script text on each language page.
const LANG_CODE = { taml: 'ta', deva: 'hi', telu: 'te', knda: 'kn', mlym: 'ml', mr: 'mr', beng: 'bn', gujr: 'gu', guru: 'pa', orya: 'or' };

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const jsonLd = (obj) => `  <script type="application/ld+json">\n${JSON.stringify(obj, null, 2).replace(/</g, '\\u003c')}\n  </script>`;

// Replace the content between <!-- page:NAME --> and <!-- /page:NAME --> markers.
function fill(html, name, content) {
  const re = new RegExp(`(<!-- page:${name} -->)[\\s\\S]*?(<!-- /page:${name} -->)`);
  if (!re.test(html)) throw new Error(`Marker page:${name} not found`);
  return html.replace(re, (_, a, b) => `${a}${content}${b}`);
}

const ARROW = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>';

// Links to every task page, shown above the footer on all pages.
const footLinks = `
          <nav class="lp-tasks" aria-label="PDF tools">
            ${tasks.map((p) => `<a href="/${p.slug}/">${esc(p.nav)}</a>`).join('\n            ')}
          </nav>
          <nav class="lp-tasks lp-tasks-langs" aria-label="Edit PDFs by language">
            ${langs.map((p) => `<a href="/${p.slug}/">${esc(p.nav)}</a>`).join('\n            ')}
          </nav>
          `;

// Language chips in the "Edit PDFs in your language" section.
const langChips = (current) => `
            <nav class="lp-langs" aria-label="Edit PDFs by language">
              ${langs.map((p) => `<a href="/${p.slug}/"${p === current ? ' aria-current="page"' : ''}><b lang="${LANG_CODE[p.typeLang]}">${esc(p.native)}</b><span>${esc(p.nav.replace(/^Edit | PDF$/g, ''))}</span></a>`).join('\n              ')}
            </nav>
            `;

// "Popular tasks" block for the home page.
const homeContent = `
          <section class="tp tp-first" aria-labelledby="tp-popular">
            <h2 class="tp-h" id="tp-popular">Popular tasks</h2>
            <ul class="tp-cards">
              ${tasks.map((p) => `<li><a href="/${p.slug}/"><b>${esc(p.nav)}</b><span>${esc(p.blurb)}</span>${ARROW}</a></li>`).join('\n              ')}
            </ul>
          </section>
          `;

function pageContent(p) {
  const others = tasks.filter((q) => q !== p);
  return `
          <section class="tp tp-first" aria-labelledby="tp-how">
            <h2 class="tp-h" id="tp-how">How it works</h2>
            <ol class="tp-steps">
              ${p.steps.map(([t, d]) => `<li><b>${esc(t)}</b><p>${esc(d)}</p></li>`).join('\n              ')}
            </ol>
            <button class="lp-cta open-pdf" type="button">Choose a PDF to edit</button>
          </section>
          <section class="tp" aria-labelledby="tp-why">
            <h2 class="tp-h" id="tp-why">Why PDFs Lab</h2>
            <div class="tp-why">
              ${p.why.map(([t, d]) => `<div><h3><span>${esc(t)}</span></h3><p>${esc(d)}</p></div>`).join('\n              ')}
            </div>
          </section>
          <section class="tp" aria-labelledby="tp-faq">
            <h2 class="tp-h" id="tp-faq">Questions</h2>
            <div class="tp-faq">
              ${p.faq.map(([q, a]) => `<details><summary>${esc(q)}</summary><p>${esc(a)}</p></details>`).join('\n              ')}
            </div>
          </section>
          <section class="tp" aria-labelledby="tp-more">
            <h2 class="tp-h" id="tp-more">More things you can do</h2>
            <ul class="tp-cards">
              ${others.map((q) => `<li><a href="/${q.slug}/"><b>${esc(q.nav)}</b><span>${esc(q.blurb)}</span>${ARROW}</a></li>`).join('\n              ')}
            </ul>
          </section>
          ${p.group === 'lang' ? `<section class="tp" aria-labelledby="tp-langs">
            <h2 class="tp-h" id="tp-langs">Other languages</h2>
            <ul class="tp-cards">
              ${langs.filter((q) => q !== p).map((q) => `<li><a href="/${q.slug}/"><b>${esc(q.nav)}</b><span lang="${LANG_CODE[q.typeLang]}">${esc(q.native)}</span>${ARROW}</a></li>`).join('\n              ')}
            </ul>
          </section>
          ` : ''}<h2 class="tp-h tp-all">Everything PDFs Lab can do</h2>
          `;
}

function pageHead(p) {
  const url = `${SITE}/${p.slug}/`;
  const app = {
    '@context': 'https://schema.org',
    '@type': 'WebApplication',
    name: `PDFs Lab: ${p.nav}`,
    url,
    description: p.description,
    applicationCategory: 'BusinessApplication',
    operatingSystem: 'Any (web browser)',
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'INR' },
    image: `${SITE}/assets/og.png`,
    ...(p.group === 'lang' ? { inLanguage: ['en', LANG_CODE[p.typeLang]], alternateName: p.h1Native } : {}),
  };
  const faq = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: p.faq.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })),
  };
  const crumbs = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'PDFs Lab', item: `${SITE}/` },
      { '@type': 'ListItem', position: 2, name: p.nav, item: url },
    ],
  };
  return `
  <title>${esc(p.title)}</title>
  <meta name="description" content="${esc(p.description)}" />
  <meta name="theme-color" content="#223f9a" />
  <link rel="canonical" href="${url}" />
  <meta property="og:type" content="website" />
  <meta property="og:site_name" content="PDFs Lab" />
  <meta property="og:url" content="${url}" />
  <meta property="og:title" content="${esc(p.h1)} | PDFs Lab" />
  <meta property="og:description" content="${esc(p.description)}" />
  <meta property="og:image" content="${SITE}/assets/og.png" />
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="${esc(p.h1)} | PDFs Lab" />
  <meta name="twitter:description" content="${esc(p.description)}" />
  <meta name="twitter:image" content="${SITE}/assets/og.png" />
${jsonLd(app)}
${jsonLd(faq)}
${jsonLd(crumbs)}
  `;
}

// ---------- Home page: add task links (idempotent) ----------
let home = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
home = fill(home, 'content', homeContent);
home = fill(home, 'footlinks', footLinks);
home = fill(home, 'langs', langChips(null));
fs.writeFileSync(path.join(ROOT, 'index.html'), home);

// ---------- Task pages ----------
for (const p of pages) {
  let html = home;
  html = fill(html, 'head', pageHead(p));
  html = fill(html, 'intro', `
            <h1 class="lp-h1-task">${esc(p.h1)}</h1>${p.h1Native ? `
            <p class="lp-native" lang="${LANG_CODE[p.typeLang]}">${esc(p.h1Native)}</p>` : ''}
            <p class="lp-lede">${esc(p.lede)}</p>
            `);
  if (p.group === 'lang') html = fill(html, 'langs', langChips(p));
  html = fill(html, 'sheet', p.sheet + '\n            ');
  html = fill(html, 'content', pageContent(p));
  html = html.replace('<body class="is-landing">', `<body class="is-landing" data-start-tool="${esc(p.tool)}"${p.typeLang ? ` data-type-lang="${esc(p.typeLang)}"` : ''}>`);
  // Pages live one folder down, so shared files are linked from the site root.
  html = html.replace(/(href|src)="(css|js|vendor|assets)\//g, '$1="/$2/');
  html = html.replace('<html lang="en">', `<html lang="en">\n<!-- Generated by scripts/build-pages.js from index.html and pages/pages.js. Do not edit by hand. -->`);
  const dir = path.join(ROOT, p.slug);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'index.html'), html);
  console.log(`built /${p.slug}/`);
}

// ---------- Sitemap ----------
const today = new Date().toISOString().slice(0, 10);
const urls = ['/', ...pages.map((p) => `/${p.slug}/`)];
fs.writeFileSync(path.join(ROOT, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map((u) => `  <url>\n    <loc>${SITE}${u}</loc>\n    <lastmod>${today}</lastmod>\n  </url>`).join('\n')}
</urlset>
`);
console.log(`sitemap.xml: ${urls.length} URLs`);
