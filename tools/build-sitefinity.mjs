// Build the Sitefinity upload package from prototype pages.
//
//   node tools/build-sitefinity.mjs CCM/pages/dean-chairmen
//       → every page in that folder (each .html except index.html)
//   node tools/build-sitefinity.mjs CCM/pages/dean-chairmen/option-2-name-cards.html
//       → one page
//
// It writes:
//   <SITE>/upload/ccm-styles.css   → the design: ONE file for every page of the site.
//                                    Upload it once to the site's library and link it
//                                    from each page's CSS widget ("Link to a file"),
//                                    or paste it into the widget ("Write CSS").
//   <SITE>/upload/<page>/<option>/
//     01-content.html              → paste into a Content block (HTML view) or an Embed code widget
//     00-check-in-live-site.html   → the live page with its content area replaced by ours
//                                    (a local visual check only; nothing is uploaded)
//
// Reads:
//   - the part of the prototype between SITEFINITY:START and SITEFINITY:END
//   - <meta name="ccm-live-url"> in the prototype: the live page it replaces
//   - design-system/ccm.css with every @import inlined (one stylesheet for all sites)
//   - <SITE>/cms-links.json: the links of the shared files (fonts, graphics and
//     ccm-styles.css itself) after they are uploaded to that site's Sitefinity library.
//     Files always come from the CMS. Until a link is filled in, the build uses a
//     fallback and says so:
//       KFUPM Display and graphics → embedded in the CSS
//       IBM Plex Sans Arabic       → left out (it is only for Arabic letters)
//     Open Sans (all English text) is not uploaded: each site's theme already loads it.

import { readFile, writeFile, mkdir, readdir, stat, rm } from 'node:fs/promises';
import { existsSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { fetchLive, splitAtContent, splitAtSection, splitAtMain } from './lib/live-page.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const DS = path.join(ROOT, 'design-system');

// The font files the live sites need. KFUPM Display: headlines and big numbers.
// Open Sans (all English text) is not listed: each site's theme already loads it
// (KFUPM web team, 2026-11-23). IBM Plex Sans Arabic is for Arabic letters only
// (unicode-range), so it is optional: left out until its links are filled in.
const WEB_FONTS = [
  { family: 'KFUPM Display', weight: 400, file: 'fonts/KFUPM-Regular.woff2' },
  { family: 'KFUPM Display', weight: 700, file: 'fonts/KFUPM-Bold.woff2' },
  { family: 'KFUPM Display', weight: 900, file: 'fonts/KFUPM-Black.woff2' },
  { family: 'IBM Plex Sans Arabic', weight: 400, file: 'fonts/IBMPlexSansArabic-Regular.woff2', arabicOnly: true },
  { family: 'IBM Plex Sans Arabic', weight: 500, file: 'fonts/IBMPlexSansArabic-Medium.woff2', arabicOnly: true },
  { family: 'IBM Plex Sans Arabic', weight: 600, file: 'fonts/IBMPlexSansArabic-SemiBold.woff2', arabicOnly: true },
  { family: 'IBM Plex Sans Arabic', weight: 700, file: 'fonts/IBMPlexSansArabic-Bold.woff2', arabicOnly: true },
];
const ARABIC_RANGE = 'U+0600-06FF, U+0750-077F, U+0870-08FF, U+FB50-FDFF, U+FE70-FEFF';
const MIME = { '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2' };
const DOMAIN = { CCM: 'ccm.kfupm.edu.sa', ICS: 'ics.kfupm.edu.sa', COE: 'coe.kfupm.edu.sa', MATH: 'math.kfupm.edu.sa', ISE: 'ise.kfupm.edu.sa' };
const SITE_CSS = 'ccm-styles.css';
const MARKERS = /<!--\s*SITEFINITY:START[\s\S]*?-->([\s\S]*?)<!--\s*SITEFINITY:END\s*-->/;

const target = process.argv[2];
if (!target) {
  console.error('Usage: node tools/build-sitefinity.mjs <SITE/pages/page-folder | …/page.html>');
  process.exit(1);
}
const abs = path.resolve(ROOT, target);
const files = (await stat(abs)).isDirectory()
  ? (await readdir(abs))
      .filter((f) => f.endsWith('.html') && f !== 'index.html')
      .sort()
      .map((f) => path.join(abs, f))
      .filter((f) => MARKERS.test(readFileSync(f, 'utf8')))
  : [abs];
if (!files.length) throw new Error(`No pages with SITEFINITY:START/END markers in ${target}`);
const SITE = path.relative(ROOT, files[0]).split(path.sep)[0];

// ---- 0. Links to the shared files in this site's Sitefinity library --------
const linksFile = path.join(ROOT, SITE, 'cms-links.json');
const links = existsSync(linksFile) ? JSON.parse(readFileSync(linksFile, 'utf8')) : {};
const linkFor = (key) => {
  let url = (links[key] ?? '').trim();
  if (!url) return null;
  // Sitefinity shows its own library links as http:// (the site sits behind an https
  // proxy). Browsers block http files on an https page, so use https for our own site.
  if (DOMAIN[SITE] && url.startsWith(`http://${DOMAIN[SITE]}/`)) url = 'https://' + url.slice('http://'.length);
  if (!/^https:\/\//.test(url)) throw new Error(`${SITE}/cms-links.json: "${key}" must be a full https:// link, got "${url}"`);
  if (DOMAIN[SITE] && new URL(url).hostname !== DOMAIN[SITE]) {
    console.warn(`WARNING ${SITE}/cms-links.json: "${key}" is on ${new URL(url).hostname}, not ${DOMAIN[SITE]}. ` +
      'Upload the file to this site\'s own library: browsers block fonts that come from another website.');
  }
  return url;
};
const used = new Map(); // design-system path → 'cms' | fallback description

// ---- 1. CSS (one file for everything) -------------------------------------
async function inline(file) {
  const dir = path.dirname(file);
  // Line endings are made the same first, so Windows (CRLF) and Unix (LF) copies of a
  // file give the same build code: the code changes only when the design changes.
  // Local @font-face rules point at font files; the build adds its own embedded one.
  let css = (await readFile(file, 'utf8')).replace(/\r\n?/g, '\n').replace(/@font-face\s*\{[^}]*\}\s*/g, '');

  let out = '';
  let last = 0;
  for (const m of css.matchAll(/@import\s+url\(\s*["']?([^"')]+)["']?\s*\)\s*;[^\n]*/g)) {
    out += css.slice(last, m.index) + (await inline(path.join(dir, m[1]))).trim() + '\n';
    last = m.index + m[0].length;
  }
  css = out + css.slice(last);

  // url("../graphics/x.svg") → its CMS link, or a data URI until it's uploaded
  return css.replace(/url\(\s*["']?(?!data:|https?:|#)([^"')]+)["']?\s*\)/g, (m, ref) => {
    const p = path.join(dir, ref);
    if (!existsSync(p)) throw new Error(`Missing file referenced in ${path.relative(ROOT, file)}: ${ref}`);
    const dsPath = path.relative(DS, p).split(path.sep).join('/');
    const url = linkFor(dsPath);
    if (url) { used.set(dsPath, 'cms'); return `url("${url}")`; }
    used.set(dsPath, 'embedded in the CSS for now');
    const mime = MIME[path.extname(p).toLowerCase()] ?? 'application/octet-stream';
    return `url("data:${mime};base64,${readFileSync(p).toString('base64')}")`;
  });
}

const fontFace = (f, src) =>
  `@font-face {\n  font-family: "${f.family}";\n  src: url("${src}") format("woff2");\n` +
  `  font-weight: ${f.weight};\n  font-style: normal;\n  font-display: swap;\n` +
  (f.arabicOnly ? `  unicode-range: ${ARABIC_RANGE};\n` : '') + '}\n';
let fontFaces = '';
for (const f of WEB_FONTS) {
  const url = linkFor(f.file);
  if (f.arabicOnly && !url) {
    used.set(f.file, 'left out (only needed for Arabic text)');
  } else if (url) {
    used.set(f.file, 'cms');
    fontFaces += fontFace(f, url);
  } else {
    used.set(f.file, 'embedded in the CSS for now');
    fontFaces += fontFace(f, `data:font/woff2;base64,${(await readFile(path.join(DS, f.file))).toString('base64')}`);
  }
}

// Comments are for people reading design-system/, not for browsers: dropping them
// makes the file about a third smaller, and a comment-only change keeps the same
// build code, so nothing needs uploading again.
function stripComments(css) {
  let out = '';
  for (let i = 0; i < css.length;) {
    const c = css[i];
    if (c === '"' || c === "'") {                      // a string: copy it whole
      let j = i + 1;
      while (j < css.length && css[j] !== c) j += css[j] === '\\' ? 2 : 1;
      out += css.slice(i, j + 1); i = j + 1;
    } else if (c === '/' && css[i + 1] === '*') {      // a comment: skip it
      const end = css.indexOf('*/', i + 2);
      i = end < 0 ? css.length : end + 2;
    } else if (css.startsWith('url(', i) && !/^url\(\s*["']/.test(css.slice(i, i + 8))) {
      const end = css.indexOf(')', i);                 // an unquoted url(): copy it whole
      out += css.slice(i, end + 1); i = end + 1;
    } else { out += c; i++; }
  }
  return out.replace(/[ \t]+$/gm, '').replace(/\n{2,}/g, '\n').trim();
}
const designCss = stripComments(await inline(path.join(DS, 'ccm.css')));
// The build number changes only when the CSS itself changes, so it tells you whether
// the copy in the Sitefinity library is the latest one.
const build = createHash('sha256').update(fontFaces + designCss).digest('hex').slice(0, 8);
const header =
  `/* CCM design system for ${SITE}, build ${build} (${new Date().toISOString().slice(0, 10)}), made by tools/build-sitefinity.mjs.\n` +
  `   One stylesheet for every page of all five sites. Do not edit here: change design-system/ and rebuild. */\n`;
// @import must come first in a stylesheet, so the Google Fonts line goes before the header.
// The last rule shows the build number on pages that have <p class="ccm-build">.
const css = header + fontFaces + designCss + '\n' +
  `.ccm-scope .ccm-build::after { content: " ${build}"; }\n`;

const siteCssFile = path.join(ROOT, SITE, 'upload', SITE_CSS);
const oldBuild = existsSync(siteCssFile) ? readFileSync(siteCssFile, 'utf8').match(/, build ([0-9a-f]{8}) /)?.[1] ?? null : null;
await mkdir(path.dirname(siteCssFile), { recursive: true });
await writeFile(siteCssFile, css);

// ---- 2. Per prototype: content + live-page check ---------------------------
const kb = (s) => (Buffer.byteLength(s) / 1024).toFixed(1) + ' KB';

for (const file of files) {
  const rel = path.relative(ROOT, file).split(path.sep); // [SITE, 'pages', page, option.html]
  if (rel.length !== 4 || rel[1] !== 'pages') throw new Error(`Expected <SITE>/pages/<page>/<option>.html, got ${rel.join('/')}`);
  const [site, , pageName, fileName] = rel;
  const option = path.basename(fileName, '.html');
  const outDir = path.join(ROOT, site, 'upload', pageName, option);
  await mkdir(outDir, { recursive: true });
  // Files from the older layout (one CSS copy per option). Replaced by upload/ccm-styles.css.
  for (const old of ['01-styles.css', '02-content.html']) await rm(path.join(outDir, old), { force: true });

  const proto = await readFile(file, 'utf8');
  const liveUrl = proto.match(/<meta\s+name="ccm-live-url"\s+content="([^"]+)"/)?.[1];
  const liveSection = proto.match(/<meta\s+name="ccm-live-section"\s+content="([^"]+)"/)?.[1];
  const m = proto.match(MARKERS);
  if (!m) throw new Error(`No SITEFINITY:START/END markers in ${rel.join('/')}`);

  const lines = m[1]
    .replace(/<!--[\s\S]*?-->/g, '')   // drop comments
    .replace(/\n\s*\n+/g, '\n')        // collapse blank lines
    .split('\n');
  // Re-indent: remove the prototype's own indentation, then indent by two.
  const indent = Math.min(...lines.filter((l) => l.trim()).map((l) => l.match(/^ */)[0].length));
  const inner = lines.map((l) => '  ' + l.slice(indent)).join('\n').trim();
  // All five sites look the same (CCM colouring), so the wrapper is identical everywhere.
  const html = `<div class="ccm-scope">\n  ${inner}\n</div>\n`;
  await writeFile(path.join(outDir, '01-content.html'), html);

  let checkNote = '';
  if (!liveUrl) {
    checkNote = ' (no ccm-live-url meta: skipped live-page check)';
  } else {
    try {
      const { origin } = new URL(liveUrl);
      // Replace what's inside the Sitefinity template's main content column,
      // or a whole band of the page when the option names one (home page).
      const livePage = await fetchLive(liveUrl);
      const { before, after } = liveSection === 'main' ? splitAtMain(livePage)
        : liveSection ? splitAtSection(livePage, liveSection) : splitAtContent(livePage);
      let live = before + `\n<style>\n${css}</style>\n${html}` + after;
      live = live
        .replace(/<head>/i, `<head>\n<base href="${origin}/">`)
        .replace(/<script\b[\s\S]*?<\/script>/gi, '') // no analytics / scripts in a local check
        .replace(/<body([^>]*)>/i,
          `<body$1>\n<div style="position:sticky;top:0;z-index:9999;padding:6px 12px;background:#FFF4D6;color:#5A4300;border-bottom:1px solid #F0BA4F;font:500 13px/1.4 Segoe UI,system-ui,sans-serif;text-align:center">` +
          `Local check: the live page ${new URL(liveUrl).pathname} with its content area replaced by <b>${option}</b>. Not uploaded anywhere.</div>`);
      await writeFile(path.join(outDir, '00-check-in-live-site.html'), live);
    } catch (err) {
      checkNote = ` (skipped live-page check: ${err.message})`;
    }
  }

  console.log(`${site}/upload/${pageName}/${option}/  content ${kb(html)}${checkNote}`);
}

// ---- 3. The site stylesheet and the shared files -----------------------------
const change = oldBuild === null ? 'new file' : oldBuild === build ? 'unchanged' : `CHANGED, was build ${oldBuild}`;
console.log(`\n${SITE}/upload/${SITE_CSS}  ${kb(css)}, build ${build} (${change})`);
const cssLink = linkFor(SITE_CSS);
if (cssLink && oldBuild !== null && oldBuild !== build) {
  console.log(`  → Upload this new ${SITE_CSS} to the ${SITE} library, replacing the old file. Pages that link it update by themselves.`);
}
console.log(cssLink
  ? `  Pages link it from the CSS widget ("Link to a file"): ${cssLink}`
  : `  Not in the ${SITE} library yet: paste it into a CSS widget ("Write CSS"), or upload it and add its link to ${SITE}/cms-links.json.`);

const missing = [...used].filter(([, how]) => how !== 'cms');
console.log(`\nShared files: ${used.size - missing.length} of ${used.size} linked from the ${SITE} Sitefinity library (${SITE}/cms-links.json).`);
if (missing.length) {
  console.log('Not uploaded yet, so the build uses a fallback:');
  for (const [file, how] of missing) console.log(`  design-system/${file}  →  ${how}`);
  console.log(`Upload them to the ${SITE} Sitefinity library, paste their links into ${SITE}/cms-links.json and build again.`);
  console.log('How: docs/03-shared-files.md');
}
