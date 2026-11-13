// tests/verify-ats-latex.test.mjs — the ATS checker must read a .tex CV.
//
// verify-ats.mjs was written when `pdf` mode's only artifact was HTML. `.tex`
// became the canonical render path on 2026-09-04, and the checker did not
// merely decline to score it — it scored it as a catastrophically broken HTML
// document. The shipped LaTeX CV reported:
//
//     [critical] Missing standard section heading(s): Experience, Education,
//                Skills.
//
// about a document whose \section{} blocks say exactly those words, and exited
// 1. A gate that is wrong in the failing direction gets routed around, and then
// it is not a gate.
//
// Three checks are format-specific and each is asserted below:
//   - headings come from \section{}, not from <h1>/.section-title;
//   - the font check is HTML-only (Computer Modern is not a CSS family, and
//     flagging it would put a permanent warning on every .tex CV);
//   - the encoding promise is \pdfgentounicode=1, not <meta charset>.
//
// The other five checks read the extracted text and must behave identically, so
// the HTML fixtures at the end pin that nothing regressed on that side.
import { pass, fail, ROOT } from './helpers.mjs';
import { existsSync, readdirSync, readFileSync } from 'fs';
import { join } from 'path';
import { auditAts, isLatexSource, extractLatexHeadings, extractLatexText, isPass, DEFAULT_MIN_SCORE } from '../scripts/cv/verify-ats.mjs';

console.log('\nverify-ats — LaTeX front-end');

const check = (label, actual, expected) => {
  if (actual === expected) pass(label);
  else fail(`${label} — expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
};
const criticals = (result) => result.issues.filter((i) => i.severity === 'critical').map((i) => i.message);

// A LaTeX CV in the shape the shipped template produces: role-first
// \resumeSubheading blocks, \resumeItem bullets, an \href contact line.
function buildTexCv({ pragma = '\\pdfgentounicode=1', sections = null } = {}) {
  const body = sections ?? [
    '\\section{Experience}',
    '\\resumeSubheading{Data Engineer}{Jun. 2024 -- Present}{Acme Corp}{Remote}',
    '\\resumeItem{Built the shared orders table behind the weekly report, joining store and web exports on one product code and splitting bulk orders into single items}',
    '\\resumeItem{Wrote the scheduling service the warehouse runs on, matching each day\'s picks against stock, staff and truck slots}',
    '\\section{Projects}',
    '\\resumeProjectHeading{\\textbf{Trail Finder}}{2025 -- Present}',
    '\\resumeItem{Built a map of local hiking trails, searchable by length and grade, with a page per trail and its recent reports}',
    '\\section{Education}',
    '\\resumeSubheading{State University}{Denver, CO}{B.S. Computer Science}{May 2026}',
    '\\section{Technical Skills}',
    '\\textbf{Languages}{: Python, SQL, TypeScript, JavaScript, Java}',
  ].join('\n');
  return [
    '%-------------------------',
    '% Career-Ops LaTeX CV Template',
    '%------------------------',
    '\\documentclass[letterpaper,11pt]{article}',
    '\\usepackage[hidelinks]{hyperref}',
    '\\input{glyphtounicode}',
    pragma,
    '\\begin{document}',
    '\\begin{center}',
    '    \\textbf{\\Huge \\scshape Jane Smith} \\\\',
    '    \\small Denver, CO $|$ (303) 555-0142 $|$',
    '    \\href{mailto:jane@example.com}{\\underline{jane@example.com}}',
    '\\end{center}',
    body,
    '\\end{document}',
    '',
  ].join('\n');
}

// ── 1. Format detection ─────────────────────────────────────────────────────
// From the bytes, never the extension: modes write .tex, but a CV pasted into
// any filename is still LaTeX, and an HTML file named .tex is still HTML.
check('a \\documentclass document is LaTeX', isLatexSource('\\documentclass{article}\nhi'), true);
check('a \\begin{document} fragment is LaTeX', isLatexSource('\\begin{document}\nhi'), true);
check('an HTML document is not LaTeX', isLatexSource('<!DOCTYPE html><html><body>hi</body></html>'), false);
check('prose that merely mentions LaTeX is not LaTeX', isLatexSource('I write my CV in LaTeX.'), false);

// ── 2. Headings come from \section{} ────────────────────────────────────────
check('\\section headings are extracted and lowercased',
  JSON.stringify(extractLatexHeadings('\\section{Experience}\n\\section{Technical Skills}')),
  JSON.stringify(['experience', 'technical skills']));
check('the starred form \\section*{} counts too',
  JSON.stringify(extractLatexHeadings('\\section*{Education}')), JSON.stringify(['education']));
check('inline commands inside a heading are unwrapped',
  JSON.stringify(extractLatexHeadings('\\section{\\textbf{Experience}}')), JSON.stringify(['experience']));
check('a heading with an escaped ampersand survives',
  extractLatexHeadings('\\section{Awards \\& Honors}')[0].includes('awards'), true);

// ── 3. The shipped shape scores clean ───────────────────────────────────────
// This is the requirement in one line: the canonical CV must have NO critical
// issue. Before the front-end existed it had three.
{
  const result = auditAts(buildTexCv());
  const crit = criticals(result);
  crit.length === 0
    ? pass('a LaTeX CV has no critical ATS issues')
    : fail(`a LaTeX CV still reports critical issues: ${JSON.stringify(crit)}`);
  check('a LaTeX CV passes the default gate', isPass(result, DEFAULT_MIN_SCORE), true);
  result.score >= 90
    ? pass(`a LaTeX CV scores an A (${result.score})`)
    : fail(`a LaTeX CV scored ${result.score}, expected >= 90`);

  // The specific regression: the three required headings were all reported
  // missing, on a document that has all three.
  result.issues.some((i) => /Missing standard section heading/.test(i.message))
    ? fail('the required section headings are still reported missing on a .tex CV')
    : pass('Experience / Education / Skills are all found in the \\section blocks');

  // Computer Modern must not be flagged: there is no font-family declaration in
  // a .tex file at all, and a permanent warning on every LaTeX CV is noise.
  result.issues.some((i) => /font/i.test(i.message))
    ? fail('a .tex CV was flagged for fonts; the font check must stay HTML-only')
    : pass('the font check is skipped for LaTeX (Computer Modern is not penalised)');

  // Nor may the HTML-only structural checks fire on LaTeX markup: `tabular*`
  // is not a <table>, and \color{black} is not CSS.
  result.issues.some((i) => /<table>|multi-column|absolutely-positioned|hidden text/i.test(i.message))
    ? fail('an HTML-only layout/hidden-text check fired on LaTeX markup')
    : pass('the CSS-derived checks do not fire on LaTeX markup');
}

// ── 4. \pdfgentounicode is the LaTeX charset declaration ────────────────────
{
  const withPragma = auditAts(buildTexCv());
  const withoutPragma = auditAts(buildTexCv({ pragma: '% no unicode pragma here' }));
  check('missing \\pdfgentounicode costs the charset points',
    withPragma.score - withoutPragma.score, 5);
  withoutPragma.issues.some((i) => i.message.includes('pdfgentounicode'))
    ? pass('the missing-pragma warning names \\pdfgentounicode, not <meta charset>')
    : fail(`the missing-pragma warning does not name \\pdfgentounicode: ${JSON.stringify(withoutPragma.issues.map((i) => i.message))}`);
  withPragma.issues.some((i) => i.message.includes('meta charset'))
    ? fail('a .tex CV is still asked for a <meta charset> tag')
    : pass('a .tex CV is never asked for a <meta charset> tag');
}

// ── 5. The genuinely broken .tex still fails ────────────────────────────────
// The front-end must not become a blanket exemption: a LaTeX CV with no
// recognizable sections and no email is still critical.
{
  const bare = auditAts(buildTexCv({
    sections: ['\\section{Interests}', '\\resumeItem{Chess, hiking, and long walks on the beach}'].join('\n'),
  }).replace('\\href{mailto:jane@example.com}{\\underline{jane@example.com}}', 'Denver'));
  criticals(bare).length > 0
    ? pass('a LaTeX CV with no standard sections and no email is still critical')
    : fail('a LaTeX CV with no sections and no email passed the gate');
  check('...and does not pass the default gate', isPass(bare, DEFAULT_MIN_SCORE), false);
}

// ── 6. Text extraction ──────────────────────────────────────────────────────
{
  const text = extractLatexText(buildTexCv());
  check('the LaTeX comment banner is not part of the extracted text',
    text.includes('Career-Ops LaTeX CV Template'), false);
  check('bullet prose is part of the extracted text',
    text.includes('shared orders table behind the weekly report'), true);
  check('the email survives extraction', text.includes('jane@example.com'), true);
}

// ── 7. HTML behaviour is unchanged ──────────────────────────────────────────
// The five shared checks must still fire on HTML exactly as before.
{
  const hostile = auditAts(
    '<html><head><meta charset="utf-8"></head><body><table><tr><td>Experience</td>'
    + '<td>Skills: Python, Kubernetes and a long description of responsibilities to provide '
    + 'enough selectable text for the parser to read without tripping the low-text image '
    + 'heuristic here.</td></tr></table></body></html>'
  );
  hostile.issues.some((i) => i.message.includes('<table>'))
    ? pass('an HTML table layout is still flagged')
    : fail('the LaTeX front-end broke the HTML table check');
  hostile.issues.some((i) => i.message.includes('meta charset'))
    ? fail('an HTML document with a charset was asked for one anyway')
    : pass('the HTML charset check still reads <meta charset>');
}

// ── 8. The real artifact, when it is on this machine ────────────────────────
// output/ is gitignored user-layer, so this is conditional by design: it cannot
// fail a fresh clone, and it pins the actual requirement wherever the file
// exists (the first output/cv-*-jake.tex).
{
  const out = join(ROOT, 'output');
  const name = existsSync(out) ? readdirSync(out).sort().find(f => /^cv-.*-jake\.tex$/.test(f)) : null;
  const reference = name ? join(out, name) : null;
  if (!reference) {
    pass('(skipped) the reference .tex CV is not present in this checkout');
  } else {
    const result = auditAts(readFileSync(reference, 'utf-8'));
    const crit = criticals(result);
    crit.length === 0
      ? pass('the reference jakegut CV reports zero critical ATS issues')
      : fail(`the reference jakegut CV reports critical issues: ${JSON.stringify(crit)}`);
    check('the reference jakegut CV passes the default gate', isPass(result, DEFAULT_MIN_SCORE), true);
  }
}
