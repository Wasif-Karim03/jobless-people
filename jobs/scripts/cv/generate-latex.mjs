#!/usr/bin/env node

/**
 * generate-latex.mjs — Validate and compile a generated .tex CV file to PDF
 *
 * Usage:
 *   node scripts/cv/generate-latex.mjs <input.tex> [output.pdf]
 *   node scripts/cv/generate-latex.mjs <input.tex> [output.pdf] --compile-only
 *
 * Default: validates the template structure (from templates/cv-template.tex).
 * --compile-only: skip template validation; compile any user-owned .tex (latex-tex mode).
 *
 * Requires: tectonic (preferred) or pdflatex on PATH.
 */

import { readFile, writeFile, stat, copyFile, rm } from 'fs/promises';
import { resolve, basename, dirname, join } from 'path';
import { execFileSync } from 'child_process';
import { existsSync, mkdirSync, readFileSync } from 'fs';
import { fileURLToPath } from 'node:url';
import { isMainModule } from '../../lib/shared/is-main-module.mjs';

const MIN_SECTIONS = 4;

const REQUIRED_COMMANDS = [
  '\\\\resumeSubheading',
  '\\\\resumeItem',
  '\\\\resumeProjectHeading',
];

const CJK_RE = /[぀-ヿ㐀-鿿豈-﫿ｦ-ﾟ가-힯ᄀ-ᇿ]/;

/**
 * @param {string} content
 * @param {boolean} compileOnly
 * @returns {{ issues: string[], counts: object }}
 */
export function validateLatexContent(content, compileOnly) {
  const issues = [];
  let resumeItemCount = 0;
  let subheadingCount = 0;
  let projectHeadingCount = 0;

  if (!content.includes('\\begin{document}')) {
    issues.push('Missing \\begin{document}');
  }
  if (!content.includes('\\end{document}')) {
    issues.push('Missing \\end{document}');
  }

  if (compileOnly) {
    return {
      issues,
      counts: { resumeItems: 0, subheadings: 0, projectHeadings: 0 },
    };
  }

  const sectionCount = (content.match(/\\section\{/g) || []).length;
  if (sectionCount < MIN_SECTIONS) {
    issues.push(`Expected at least ${MIN_SECTIONS} \\section{} blocks (Education, Work Experience, Projects, Skills — or localized equivalents), found ${sectionCount}`);
  }

  if (CJK_RE.test(content)) {
    issues.push('CJK characters detected. The LaTeX template does not support Japanese/Chinese/Korean yet (pdfLaTeX setup with no CJK font). Use `pdf` mode (HTML to PDF, which renders CJK) for these CVs.');
  }

  for (const cmd of REQUIRED_COMMANDS) {
    if (!new RegExp(cmd).test(content)) {
      issues.push(`Missing command: ${cmd}`);
    }
  }

  const unresolvedMatch = content.match(/\{\{[A-Z_]+\}\}/g);
  if (unresolvedMatch) {
    issues.push(`Unresolved placeholders: ${[...new Set(unresolvedMatch)].join(', ')}`);
  }

  const lines = content.split('\n');
  for (const line of lines) {
    if (/\\resumeItem\{/.test(line)) resumeItemCount++;
    if (/\\resumeSubheading(?!Continue)/.test(line)) subheadingCount++;
    if (/\\resumeProjectHeading/.test(line)) projectHeadingCount++;
  }

  if (!content.includes('\\pdfgentounicode=1')) {
    issues.push('Missing \\pdfgentounicode=1 (ATS compatibility)');
  }

  return {
    issues,
    counts: {
      resumeItems: resumeItemCount,
      subheadings: subheadingCount,
      projectHeadings: projectHeadingCount,
    },
  };
}

/**
 * Count pages by walking the PDF's own object table.
 *
 * The fallback for machines with no `pdfinfo`. It counts page OBJECTS
 * (`/Type /Page`) rather than reading `/Count` off the page tree, because the
 * tree node is `/Type /Pages` — one word apart and the reason a naive
 * `/Type\s*\/Pages?` scan reports 1 for every document. The negative lookahead
 * on the trailing `s` is the whole check: `/Type /Pages` must NOT be counted.
 *
 * @param {string|Buffer} pdfBytes - Raw PDF bytes (or a latin1 string of them).
 * @returns {number} Page count, or 0 when nothing page-shaped was found.
 */
export function countPageObjects(pdfBytes) {
  const text = Buffer.isBuffer(pdfBytes) ? pdfBytes.toString('latin1') : String(pdfBytes);
  return (text.match(/\/Type\s*\/Page(?![a-zA-Z])/g) || []).length;
}

/**
 * Page count of a compiled PDF: `pdfinfo` when it is installed, else the
 * object-table walk above.
 *
 * `pdfinfo` (poppler) parses the real page tree, so it is right about linearized
 * and object-stream PDFs where a byte scan can undercount. It is also absent on
 * plenty of machines, and a missing page count must never fail a compile that
 * produced a perfectly good PDF — so every failure here returns null and the
 * caller simply omits `pages`.
 *
 * @param {string} pdfPath - Absolute path to the compiled PDF.
 * @returns {number|null} Page count, or null when it could not be determined.
 */
export function pdfPageCount(pdfPath) {
  try {
    const out = execFileSync('pdfinfo', [pdfPath], { stdio: 'pipe', timeout: 30_000 }).toString();
    const m = out.match(/^Pages:\s+(\d+)/m);
    if (m) return Number(m[1]);
  } catch { /* no pdfinfo, or it could not read the file */ }
  // Tectonic uses compressed object streams; raw /Type /Page scans can miss them.
  if (process.platform === 'darwin') {
    try {
      const script = fileURLToPath(new URL('../../../tools/pdf_text.swift', import.meta.url));
      const parsed = JSON.parse(execFileSync('/usr/bin/swift', [script, resolve(pdfPath)], { stdio: 'pipe', timeout: 60000 }).toString());
      if (Number.isInteger(parsed.pages) && parsed.pages > 0) return parsed.pages;
    } catch { /* unsupported/unreadable PDF: retain the legacy plain-object fallback */ }
  }
  try {
    const count = countPageObjects(readFileSync(pdfPath));
    return count > 0 ? count : null;
  } catch {
    return null;
  }
}

/**
 * @param {string} absPath
 * @param {string} content
 * @param {string|null} outputPath
 * @param {boolean} compileOnly
 * @returns {Promise<object>}
 */
export async function compileLatexFile(absPath, content, outputPath, compileOnly) {
  const { issues, counts } = validateLatexContent(content, compileOnly);
  const fileInfo = await stat(absPath);
  const sizeKB = (fileInfo.size / 1024).toFixed(1);

  const report = {
    file: basename(absPath),
    path: absPath,
    sizeKB: parseFloat(sizeKB),
    counts,
    issues,
    valid: issues.length === 0,
    compileOnly,
  };

  if (issues.length > 0) {
    return report;
  }

  const texDir = dirname(absPath);
  const texBase = basename(absPath, '.tex');
  const defaultPdf = join(texDir, `${texBase}.pdf`);
  const targetPdf = outputPath ? resolve(outputPath) : defaultPdf;

  const targetDir = dirname(targetPdf);
  if (!existsSync(targetDir)) {
    mkdirSync(targetDir, { recursive: true });
  }

  let engine = null;
  for (const candidate of ['tectonic', 'pdflatex']) {
    try {
      execFileSync(candidate, ['--version'], { stdio: 'pipe' });
      engine = candidate;
      break;
    } catch { /* not found */ }
  }

  if (!engine) {
    report.compiled = false;
    report.compileError = 'No LaTeX engine found. Install tectonic (brew install tectonic) or pdflatex.';
    return report;
  }

  report.engine = engine;

  let compilePath = absPath;
  if (engine === 'tectonic') {
    const patched = content
      .replace(/\\pdfgentounicode\s*=\s*\d+[^\n]*\n?/g, '')
      .replace(/\\input\{glyphtounicode\}[^\n]*\n?/g, '');
    compilePath = join(texDir, `${texBase}._tectonic.tex`);
    await writeFile(compilePath, patched, 'utf-8');
  }

  try {
    if (engine === 'tectonic') {
      // --keep-logs, because the failure path below reads `<base>._tectonic.log`
      // and tectonic discards its log by default — without this the log never
      // exists and every compile error degrades to the bare spawn message.
      execFileSync('tectonic', ['--keep-logs', '--outdir', texDir, compilePath], {
        cwd: texDir,
        stdio: 'pipe',
        timeout: 120_000,
      });
    } else {
      const pdflatexArgs = [
        '-no-shell-escape',
        '-interaction=nonstopmode',
        '-halt-on-error',
        `-output-directory=${texDir}`,
        absPath,
      ];
      execFileSync('pdflatex', pdflatexArgs, { cwd: texDir, stdio: 'pipe', timeout: 120_000 });
      execFileSync('pdflatex', pdflatexArgs, { cwd: texDir, stdio: 'pipe', timeout: 120_000 });
    }

    report.compiled = true;
  } catch (err) {
    // The log belongs to the file the ENGINE compiled, which for tectonic is the
    // patched `<base>._tectonic.tex`, not `<base>.tex`. Reading `${texBase}.log`
    // found nothing on the tectonic path (or, worse, a stale log from an earlier
    // pdflatex run), so every tectonic failure reported the bare execFileSync
    // message — "Command failed" — instead of the `!` lines that say which macro
    // blew up.
    const compileBase = basename(compilePath, '.tex');
    const logPath = join(texDir, `${compileBase}.log`);
    let latexError = err.message;
    try {
      const log = await readFile(logPath, 'utf-8');
      const errorLines = log.split('\n').filter(l => l.startsWith('!'));
      if (errorLines.length > 0) {
        latexError = errorLines.join('\n');
      }
    } catch { /* no log */ }
    // Last resort: the engine's own stderr. tectonic reports some failures
    // (a missing file, a network problem fetching a package) before it ever
    // opens a log, and `err.message` for those is only the command line.
    if (latexError === err.message) {
      const stderr = String(err?.stderr ?? '').trim();
      if (stderr) latexError = `${err.message}\n${stderr}`;
    }

    report.compiled = false;
    report.compileError = latexError;
  }

  if (report.compiled) {
    const compileBase = basename(compilePath, '.tex');
    const compiledPdf = join(texDir, `${compileBase}.pdf`);

    try {
      await copyFile(compiledPdf, targetPdf);
      if (resolve(compiledPdf) !== resolve(targetPdf)) {
        await rm(compiledPdf).catch(() => {});
      }

      const pdfStat = await stat(targetPdf);
      report.pdf = {
        path: targetPdf,
        sizeKB: parseFloat((pdfStat.size / 1024).toFixed(1)),
      };
      const pages = pdfPageCount(targetPdf);
      if (pages !== null) report.pages = pages;
    } catch (err) {
      report.postCompileError = `Failed to finalize PDF: ${err.message}`;
    }

    const auxExts = ['.aux', '.log', '.out', '.fls', '.fdb_latexmk', '.synctex.gz'];
    for (const ext of auxExts) {
      await rm(join(texDir, `${compileBase}${ext}`)).catch(() => {});
    }
  }

  // The patched copy tectonic compiles is an internal artifact, and leaving it
  // behind on FAILURE was the case that mattered: the next run's validator sees
  // a second .tex beside the real one, and a user looking at the folder cannot tell
  // which file is theirs. Unconditional, and outside the success branch.
  if (engine === 'tectonic' && resolve(compilePath) !== resolve(absPath)) {
    await rm(compilePath).catch(() => {});
  }

  return report;
}

async function main() {
  const rawArgs = process.argv.slice(2);
  const compileOnly = rawArgs.includes('--compile-only');
  const args = rawArgs.filter(a => !a.startsWith('--'));
  const inputPath = args[0];
  const outputPath = args[1];

  if (!inputPath) {
    console.error('Usage: node scripts/cv/generate-latex.mjs <input.tex> [output.pdf] [--compile-only]');
    process.exit(1);
  }

  const absPath = resolve(inputPath);

  let content;
  try {
    content = await readFile(absPath, 'utf-8');
  } catch (err) {
    console.error(`Error reading ${absPath}: ${err.message}`);
    process.exit(1);
  }

  const report = await compileLatexFile(absPath, content, outputPath || null, compileOnly);
  console.log(JSON.stringify(report, null, 2));
  process.exit(report.compiled ? 0 : (report.valid ? 1 : 1));
}

if (isMainModule(import.meta.url)) {
  main().catch((err) => {
    console.error(`generate-latex: ${String(err?.message || err).split('\n')[0]}`);
    process.exit(1);
  });
}
