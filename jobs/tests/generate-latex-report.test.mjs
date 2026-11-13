// tests/generate-latex-report.test.mjs — the LaTeX renderer's report.
//
// Two things on generate-latex.mjs fail silently on their own:
//
//   1. `pages`. The HTML renderer has always reported a page count, and the
//      one-page rule is the single most common CV constraint. Without it the
//      LaTeX path shipped a two-page CV with a green report.
//   2. Cleanup. tectonic compiles a patched copy at `<base>._tectonic.tex`.
//      It was deleted only on SUCCESS, so a failed compile left a second .tex
//      beside the user's own — and the failure path also read the wrong log
//      (`<base>.log`), so every tectonic error reported "Command failed"
//      instead of the `!` line naming the broken macro.
//
// The page-count helper is tested on a synthetic PDF rather than a compiled one
// so the assertion holds with no LaTeX engine installed; the end-to-end compile
// is skipped (as a warning, not a pass) when no engine is on PATH.
import { pass, fail, warn, ROOT, NODE, run, lastRunFailure } from './helpers.mjs';
import { mkdtempSync, writeFileSync, readFileSync, rmSync, existsSync, mkdirSync, readdirSync, realpathSync } from 'fs';
import { execFileSync } from 'child_process';
import { join } from 'path';
import { tmpdir } from 'os';
import { countPageObjects, pdfPageCount, compileLatexFile } from '../scripts/cv/generate-latex.mjs';

console.log('\ngenerate-latex — page count, tectonic cleanup');

const check = (label, actual, expected) => {
  if (actual === expected) pass(label);
  else fail(`${label} — expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
};

// ── 1. countPageObjects ─────────────────────────────────────────────────────
// A minimal two-page PDF skeleton. The `/Type /Pages` tree node is the trap:
// it is one letter away from `/Type /Page` and appears exactly once per
// document, so a pattern that matches it reports "1 page" for every PDF ever
// written — which looks correct on the one-page CV that is the common case.
const TWO_PAGE_PDF = [
  '%PDF-1.4',
  '1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj',
  '2 0 obj << /Type /Pages /Kids [3 0 R 4 0 R] /Count 2 >> endobj',
  '3 0 obj << /Type /Page /Parent 2 0 R >> endobj',
  '4 0 obj << /Type /Page /Parent 2 0 R >> endobj',
  'trailer << /Root 1 0 R >>',
  '%%EOF',
].join('\n');

check('a two-page PDF counts as 2', countPageObjects(TWO_PAGE_PDF), 2);
check('the /Type /Pages tree node is not counted as a page',
  countPageObjects('%PDF-1.4\n2 0 obj << /Type /Pages /Count 7 >> endobj\n'), 0);
check('a one-page PDF counts as 1',
  countPageObjects('%PDF-1.4\n1 0 obj << /Type /Pages /Count 1 >> endobj\n2 0 obj << /Type /Page >> endobj\n'), 1);
// PDF writers vary on the space after `/Type`; both spellings are the same key.
check('the no-space spelling /Type/Page is counted',
  countPageObjects('%PDF-1.4\n3 0 obj</Type/Page/Parent 2 0 R>>endobj\n'), 1);
check('a Buffer is accepted as well as a string',
  countPageObjects(Buffer.from(TWO_PAGE_PDF, 'latin1')), 2);
check('a document with no page objects counts 0', countPageObjects('not a pdf'), 0);

// A missing file must produce null, not a throw and not a wrong number: a page
// count that cannot be determined has to be OMITTED from the report, never
// guessed at.
check('pdfPageCount returns null for a file that does not exist',
  pdfPageCount(join(tmpdir(), 'job-search-no-such-file-12345.pdf')), null);

// ── 2. End-to-end: compile, count, clean up ──────────────────────────
// Skipped as a WARNING, not a pass, when no engine is installed: a green line
// for a check that never ran is exactly how a renderer regression ships.
function hasEngine() {
  for (const engine of ['tectonic', 'pdflatex']) {
    try {
      execFileSync(engine, ['--version'], { stdio: 'pipe' });
      return engine;
    } catch { /* not on PATH */ }
  }
  return null;
}

const MINIMAL_TEX = [
  '\\documentclass[letterpaper,11pt]{article}',
  '\\usepackage[empty]{fullpage}',
  '\\input{glyphtounicode}',
  '\\pdfgentounicode=1',
  '\\newcommand{\\resumeItem}[1]{\\item\\small{#1}}',
  '\\newcommand{\\resumeSubheading}[4]{\\textbf{#1} #2 \\textit{#3} #4}',
  '\\newcommand{\\resumeProjectHeading}[2]{#1 #2}',
  '\\begin{document}',
  '\\section{Experience}',
  '\\resumeSubheading{Engineer}{2024}{Corp}{Remote}',
  '\\begin{itemize}\\resumeItem{Did a thing}\\end{itemize}',
  '\\section{Projects}',
  '\\resumeProjectHeading{Archive}{2025}',
  '\\section{Education}',
  '\\section{Technical Skills}',
  '\\end{document}',
  '',
].join('\n');

{
  const engine = hasEngine();
  if (!engine) {
    warn('no LaTeX engine on PATH — skipped the compile/pages end-to-end');
  } else {
    const ws = realpathSync(mkdtempSync(join(tmpdir(), 'generate-latex-e2e-')));
    try {
      mkdirSync(join(ws, 'work'), { recursive: true });
      const texPath = join(ws, 'work', 'resume.tex');
      const pdfPath = join(ws, 'work', 'resume.pdf');
      writeFileSync(texPath, MINIMAL_TEX);
      const report = await compileLatexFile(texPath, MINIMAL_TEX, pdfPath, false);

      if (!report.compiled) {
        // A machine with an engine but no package cache and no network cannot
        // compile; that is an environment fact, not a regression in this file.
        warn(`compile failed (${engine}), so pages were not asserted: ${String(report.compileError).split('\n')[0]}`);
      } else {
        check('a one-page CV reports pages: 1', report.pages, 1);
        check('the PDF is written to the requested path', existsSync(pdfPath), true);
      }

      // True whether or not the compile succeeded: the patched copy tectonic
      // works from is an internal artifact and must never be left behind.
      const leftovers = readdirSync(join(ws, 'work')).filter((f) => f.includes('_tectonic'));
      check('no _tectonic intermediate is left in the output directory',
        JSON.stringify(leftovers), '[]');
    } finally {
      rmSync(ws, { recursive: true, force: true });
    }
  }
}

// ── 3. A failing compile reads the right log ────────────────────────────────
// The engine compiles `<base>._tectonic.tex`, so its log is
// `<base>._tectonic.log`. Reading `<base>.log` found nothing and the report
// carried the bare spawn message. Assert the `!` line reaches the caller.
{
  const engine = hasEngine();
  if (engine !== 'tectonic') {
    warn(`tectonic not on PATH (engine: ${engine ?? 'none'}) — skipped the compile-error log assertion`);
  } else {
    const dir = realpathSync(mkdtempSync(join(tmpdir(), 'generate-latex-err-')));
    try {
      const texPath = join(dir, 'broken.tex');
      const broken = MINIMAL_TEX.replace('\\resumeItem{Did a thing}', '\\thisCommandDoesNotExist{boom}');
      writeFileSync(texPath, broken);
      const report = await compileLatexFile(texPath, broken, join(dir, 'broken.pdf'), false);
      check('a broken document does not report compiled', report.compiled, false);
      /^!/m.test(String(report.compileError))
        ? pass('the compile error carries the engine\'s own "!" diagnostic line')
        : fail(`the compile error is the bare spawn message, so the wrong log was read: ${String(report.compileError).split('\n')[0]}`);
      const leftovers = readdirSync(dir).filter((f) => f.includes('_tectonic.tex'));
      check('a FAILED compile also cleans up its _tectonic intermediate',
        JSON.stringify(leftovers), '[]');
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  }
}

// The CLI takes <input.tex> <output.pdf>, and an invalid document still prints its report.
{
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'generate-latex-cli-')));
  try {
    const texPath = join(dir, 'bad.tex');
    // Deliberately invalid (no \begin{document}) so this exits before compiling:
    // the assertion is about argument parsing, not about the LaTeX toolchain.
    writeFileSync(texPath, '\\documentclass{article}\n');
    // An invalid document exits 1 while still printing its report, so run()
    // returns null and the JSON has to come off the captured stdout.
    const out = run(NODE, [join(ROOT, 'scripts/cv/generate-latex.mjs'), texPath, join(dir, 'bad.pdf')]);
    const stdout = out ?? lastRunFailure()?.stdout ?? '';
    let json = {};
    try { json = JSON.parse(stdout.trim() || '{}'); } catch { /* asserted below */ }
    check('the report names the input', json.file, 'bad.tex');
    check('an invalid document is still reported as invalid', json.valid, false);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
