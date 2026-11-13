// generate-pdf renders a cover letter: the template filled, one page, inside the root only, with the
// ATS text fold. Chromium runs for real (the postinstall puts it there).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { NODE, ROOT, rmSync, run, formatRunFailure } from './helpers.mjs';
import { countPdfPages, injectPrintPageCss, normalizeTextForATS, renderLetter } from '../scripts/cv/generate-pdf.mjs';

const fill = (vars) => readFileSync(join(ROOT, 'templates', 'cover-letter-template.html'), 'utf8')
  .replace(/\{\{([A-Z_]+)\}\}/g, (_, k) => vars[k] ?? '');

const LETTER = fill({
  NAME: 'Test Candidate', CONTACT_LINE: 't@example.com', ROLE_TITLE: 'Strategic Finance Manager',
  DATELINE: 'November 2, 2026', GREETING_BLOCK: '<p>Dear hiring team,</p>',
  OPENING: 'I build the models a finance team decides with — quickly.', PROFILE_INTRO: 'Five years in FP&amp;A.',
  CLOSING_BLOCK: '<p>Thank you.</p>', SIGNATURE_BLOCK: '<p>Test Candidate</p>',
});

const root = () => realpathSync(mkdtempSync(join(tmpdir(), 'letter-')));

test('the ATS fold turns dashes and smart quotes to ASCII in text, not in tags or style', () => {
  const { html, replacements } = normalizeTextForATS('<p title="a—b">x — “y”</p><style>a::before{content:"—"}</style>');
  assert.equal(html, '<p title="a—b">x - "y"</p><style>a::before{content:"—"}</style>');
  assert.deepEqual(replacements, { 'em-dash': 1, 'smart-double-quote': 2 });
});

test('the page rule goes in the head, Letter by default, A4 on ask', () => {
  assert.match(injectPrintPageCss('<html><head></head></html>'), /<style id="page-setup">\n@page \{ size: Letter;[^]*<\/head>/);
  assert.match(injectPrintPageCss('<p>x</p>', 'a4'), /^<style id="page-setup">\n@page \{ size: A4;/);
});

test('a letter renders to one page where it is asked, and leaves no temp file', async () => {
  const dir = root();
  try {
    const out = join(dir, 'data', 'work', '3', 'letter.pdf');
    const r = await renderLetter(LETTER, out, { root: dir });
    assert.equal(r.pages, 1);
    assert.ok(existsSync(out));
    assert.equal(countPdfPages(readFileSync(out)), 1);
    assert.deepEqual(readdirSync(join(dir, 'data', 'work', '3')), ['letter.pdf']);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

test('a PDF outside the root is refused before Chromium starts', async () => {
  const dir = root();
  const other = root();
  try {
    let launched = false;
    await assert.rejects(renderLetter(LETTER, join(other, 'letter.pdf'), { root: dir, launchBrowser: () => { launched = true; } }), /goes under/);
    assert.equal(launched, false);
  } finally { rmSync(dir, { recursive: true, force: true }); rmSync(other, { recursive: true, force: true }); }
});

test('the command line: html in, pdf out, under JOB_SEARCH_ROOT', () => {
  const dir = root();
  try {
    mkdirSync(join(dir, 'work'));
    writeFileSync(join(dir, 'work', 'letter.html'), LETTER);
    const out = run(NODE, [join(ROOT, 'scripts/cv/generate-pdf.mjs'), join(dir, 'work', 'letter.html'), join(dir, 'work', 'letter.pdf')],
      { env: { ...process.env, JOB_SEARCH_ROOT: dir }, timeout: 60000 });
    assert.ok(out, `the run failed${formatRunFailure()}`);
    assert.match(out, /\(1 page, [\d.]+ KB\)/);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
