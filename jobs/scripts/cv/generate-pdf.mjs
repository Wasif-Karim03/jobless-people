#!/usr/bin/env node
// A cover letter, HTML to PDF, through headless Chromium. Letters only: the resume is LaTeX
// (build-cv-latex + generate-latex). Build in a work folder, then `job file <n> letter <pdf>`.
//
//   node scripts/cv/generate-pdf.mjs <letter.html> <letter.pdf> [--format=letter|a4]

import { chromium } from 'playwright';
import { randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, realpathSync } from 'node:fs';
import { readFile, unlink, writeFile } from 'node:fs/promises';
import { basename, dirname, isAbsolute, relative, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { injectThemeStyle, readStyleTokens } from '../../lib/cv/theme-style.mjs';
import { isMainModule } from '../../lib/shared/is-main-module.mjs';
import { paths } from '../../lib/root.mjs';

const PAGE_MARGIN = '0.6in';

// ATS readers garble dashes, smart quotes, zero-width marks and arrows: plain ASCII in body text only
// (style, script, tags and attributes untouched). **bold** becomes <strong>.
export function normalizeTextForATS(html) {
  const replacements = {};
  const bump = (key) => { replacements[key] = (replacements[key] || 0) + 1; };
  const swaps = [
    [/—/g, '-', 'em-dash'], [/–/g, '-', 'en-dash'],
    [/[“”„‟]/g, '"', 'smart-double-quote'], [/[‘’‚‛]/g, "'", 'smart-single-quote'],
    [/…/g, '...', 'ellipsis'], [/[​‌‍⁠﻿]/g, '', 'zero-width'], [/ /g, ' ', 'nbsp'],
    [/\s*→\s*/g, ' to ', 'right-arrow'], [/\s*←\s*/g, ' from ', 'left-arrow'], [/\s*[↑↓]\s*/g, ' ', 'vert-arrow'],
    [/\s*·\s*/g, ' | ', 'middot'], [/\s*•\s*/g, ' | ', 'bullet'],
    [/€/g, 'EUR ', 'euro'], [/£/g, 'GBP ', 'pound'],
  ];
  const clean = (text) => {
    let t = text;
    for (const [re, to, key] of swaps) t = t.replace(re, () => { bump(key); return to; });
    return t.replace(/\*\*([^*]+?)\*\*/g, (_, inner) => { bump('markdown-bold'); return `<strong>${inner}</strong>`; });
  };
  const masks = [];
  const masked = html.replace(/<(style|script)\b[^>]*>[\s\S]*?<\/\1>/gi, (m) => `\u0000MASK${masks.push(m) - 1}\u0000`);
  let out = '';
  let i = 0;
  while (i < masked.length) {
    const lt = masked.indexOf('<', i);
    if (lt === -1) { out += clean(masked.slice(i)); break; }
    out += clean(masked.slice(i, lt));
    const gt = masked.indexOf('>', lt);
    if (gt === -1) { out += masked.slice(lt); break; }
    out += masked.slice(lt, gt + 1);
    i = gt + 1;
  }
  return { html: out.replace(/\u0000MASK(\d+)\u0000/g, (_, n) => masks[Number(n)]), replacements };
}

// The page size, at the margin the template (or his style: block) sets.
export function injectPrintPageCss(html, format = 'letter') {
  const size = String(format).toLowerCase() === 'a4' ? 'A4' : 'Letter';
  const style = `<style id="page-setup">\n@page { size: ${size}; margin: var(--page-margin, ${PAGE_MARGIN}); }\n</style>`;
  if (/<\/head>/i.test(html)) return html.replace(/<\/head>/i, () => `${style}\n</head>`);
  if (/<html\b[^>]*>/i.test(html)) return html.replace(/<html\b[^>]*>/i, (m) => `${m}\n<head>\n${style}\n</head>`);
  return `${style}\n${html}`;
}

// The page count from the PDF's page tree (text that looks like a page in a stream doesn't count).
export function countPdfPages(pdf) {
  const text = pdf.toString('latin1');
  const objects = new Map();
  for (const m of text.matchAll(/(?:^|[\r\n])(\d+)\s+(\d+)\s+obj\b([\s\S]*?)\bendobj\b/g)) {
    const at = m[3].search(/\bstream(?:\r?\n|\r)/);
    objects.set(`${m[1]} ${m[2]}`, at === -1 ? m[3] : m[3].slice(0, at));
  }
  const catalog = [...objects.values()].find((body) => /\/Type\s*\/Catalog\b/.test(body));
  const ref = catalog?.match(/\/Pages\s+(\d+)\s+(\d+)\s+R\b/);
  const pages = ref ? objects.get(`${ref[1]} ${ref[2]}`) : null;
  const count = Number((pages && /\/Type\s*\/Pages\b/.test(pages) ? pages.match(/\/Count\s+(\d+)\b/) : null)?.[1]);
  if (!Number.isInteger(count) || count < 1) throw new Error("can't read the page count from the PDF");
  return count;
}

// Inside the root, symlinks followed: the letter is built from a posting, which isn't trusted.
function insideRoot(file, root) {
  let probe = file;
  const tail = [];
  while (!existsSync(probe) && dirname(probe) !== probe) { tail.unshift(basename(probe)); probe = dirname(probe); }
  const rel = relative(realpathSync(root), resolve(realpathSync(probe), ...tail));
  return rel !== '' && !rel.startsWith('..') && !isAbsolute(rel);
}

// The letter's HTML to a PDF. No scripts and no network in the page: the HTML carries posting text.
export async function renderLetter(html, output, { format = 'letter', root = paths().root, launchBrowser } = {}) {
  const out = resolve(output);
  if (!insideRoot(out, root)) throw new Error(`the PDF goes under ${root}, not ${out}`);
  mkdirSync(dirname(out), { recursive: true });
  let page = normalizeTextForATS(html).html;
  page = injectThemeStyle(page, readStyleTokens(paths(root).profile));
  page = injectPrintPageCss(page, format);
  const tmp = resolve(dirname(out), `.render-${randomUUID()}.html`);
  await writeFile(tmp, page, 'utf-8');
  const browser = await (launchBrowser || ((o) => chromium.launch(o)))({ headless: true });
  try {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const tab = await context.newPage();
    await tab.route('**/*', (r) => (/^(file|data):/.test(r.request().url()) ? r.continue() : r.abort()));
    await tab.goto(pathToFileURL(tmp).href, { waitUntil: 'load' });
    await tab.evaluate(() => document.fonts.ready);
    const pdf = await tab.pdf({ printBackground: true, margin: { top: '0', right: '0', bottom: '0', left: '0' }, preferCSSPageSize: true });
    await writeFile(out, pdf);
    return { output: out, pages: countPdfPages(pdf), size: pdf.length };
  } finally {
    await browser.close().catch(() => {});
    await unlink(tmp).catch(() => {});
  }
}

async function main() {
  const args = process.argv.slice(2);
  const [input, output] = args.filter((a) => !a.startsWith('--'));
  const format = (args.find((a) => a.startsWith('--format=')) || '--format=letter').split('=')[1];
  if (!input || !output || !['letter', 'a4'].includes(format)) {
    console.error('Usage: node scripts/cv/generate-pdf.mjs <letter.html> <letter.pdf> [--format=letter|a4]');
    process.exit(1);
  }
  const result = await renderLetter(await readFile(resolve(input), 'utf-8'), output, { format });
  console.log(`PDF: ${result.output} (${result.pages} page${result.pages === 1 ? '' : 's'}, ${(result.size / 1024).toFixed(1)} KB)`);
  if (result.pages > 1) console.warn('A letter is one page: cut it.');
}

if (isMainModule(import.meta.url)) {
  main().catch((err) => { console.error(`PDF failed: ${err.message}`); process.exit(1); });
}
