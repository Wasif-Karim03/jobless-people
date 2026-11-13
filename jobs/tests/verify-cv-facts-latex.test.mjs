// tests/verify-cv-facts-latex.test.mjs — the fact gate must read a .tex CV as a
// document, not as a soup of punctuation.
//
// `.tex` became the canonical CV render path, which put stripMarkup() in front
// of LaTeX for the first time. Two constructs in the shipped template then
// manufactured metric claims out of nothing, and both BLOCKED a CV whose every
// number was true — the worst failure this gate has, because the fix a user
// reaches for is to delete a real achievement:
//
//   1. `%` is a comment in LaTeX, but survived command-stripping as a percent
//      sign. `\pdfgentounicode=1` followed by the template's `%-----` rule line
//      collapsed to "=1 %----", and the claim extractor read the metric "1 %".
//   2. `\section{Projects}` collapsed to a bare space, gluing the heading onto
//      the last bullet: "...delivered 4 residence-hall programs per semester"
//      + "Projects" was read as the count claim "4 projects".
//
// Both phantoms are asserted at the claim level (what actually failed the CV),
// AND at the stripMarkup level (the mechanism), so a future rewrite of either
// rule cannot pass by accident.
//
// The third case is the one that makes the `%` fix non-trivial: in HTML and
// markdown, `%` is a REAL percent sign. Killing the rest of the line
// unconditionally would delete the very claims this gate exists to check, so
// the comment strip is gated on the source actually being a LaTeX document.
import { pass, fail } from './helpers.mjs';
import { metricClaims, stripMarkup } from '../scripts/cv/verify-cv-facts.mjs';

console.log('\nverify-cv-facts — LaTeX sources produce no phantom claims');

const check = (label, actual, expected) => {
  if (actual === expected) pass(label);
  else fail(`${label} — expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
};

// ── 1. A LaTeX comment is not a percent sign ────────────────────────────────
// The exact shape from templates/cv-template.tex: the ATS pragma, then a rule
// line of `%`. Pre-fix this stripped to "=1 %----…" and yielded the claim "1 %".
const TEX_COMMENT = [
  '\\documentclass[letterpaper,11pt]{article}',
  '% Ensure that generate pdf is machine readable/ATS parsable',
  '\\pdfgentounicode=1',
  '%-------------------------',
  '% Custom commands',
  '\\begin{document}',
  'Shipped a thing.',
  '\\end{document}',
].join('\n');

const commentClaims = [...metricClaims(TEX_COMMENT)];
check('a LaTeX comment line produces no "1 %" metric claim', commentClaims.includes('1 %'), false);
check('a LaTeX comment line produces no metric claims at all', commentClaims.length, 0);
check('the comment text itself is stripped from the extracted document',
  stripMarkup(TEX_COMMENT).includes('%'), false);

// An ESCAPED percent is a literal percent in LaTeX — real content, and the
// escaper (lib/cv/latex-escape.mjs) emits it for EVERY `%` a candidate types. Two
// things have to be true for it to reach the gate: the comment strip must not
// delete the rest of the line, and stripMarkup must give the backslash back
// (`45\%` matches no claim pattern). Miss the second and every percent claim in
// a generated .tex CV is invisible — a false pass, not a false failure.
const TEX_ESCAPED_PERCENT = [
  '\\documentclass{article}',
  '\\begin{document}',
  '\\resumeItem{Cut infrastructure cost 30\\% in one quarter}',
  '\\end{document}',
].join('\n');
check('an escaped \\% is kept as a real percent claim',
  [...metricClaims(TEX_ESCAPED_PERCENT)].includes('30%'), true);

// ── 2. A sectioning command is a block boundary ─────────────────────────────
// Pre-fix, `\section{Projects}` collapsed to ' ' and the count extractor read
// across it: "4 residence-hall programs per semester" + "Projects" -> "4 projects".
const TEX_SECTION_GLUE = [
  '\\documentclass{article}',
  '\\begin{document}',
  '\\section{Experience}',
  '\\resumeItem{Mediated roommate conflicts and renegotiated agreements; designed and delivered 4 residence-hall programs per semester}',
  '\\section{Projects}',
  '\\resumeItem{Built a production archive of a university newspaper}',
  '\\end{document}',
].join('\n');

const glueClaims = [...metricClaims(TEX_SECTION_GLUE)];
check('a \\section heading is not glued onto the previous bullet as "4 projects"',
  glueClaims.includes('4 projects'), false);
check('stripMarkup puts a sentence break between the bullet and the next heading',
  /per semester\s*\.\s*Projects/.test(stripMarkup(TEX_SECTION_GLUE)), true);

// The block split must SEPARATE the blocks, not suppress the claims inside
// them: a boundary rule that ate the sentence would also make the phantom go
// away, and the assertion above alone cannot tell those two apart. "services"
// is used here because it is a noun COUNT_CLAIM_RE actually recognises
// ("programs" is not in its lexicon, which is why the fixture above can only be
// asserted negatively).
const TEX_REAL_COUNT = [
  '\\documentclass{article}',
  '\\begin{document}',
  '\\resumeItem{Cut p99 latency across 14 services}',
  '\\section{Projects}',
  '\\end{document}',
].join('\n');
const realCountClaims = [...metricClaims(TEX_REAL_COUNT)];
check('a real count claim inside a bullet survives the block split',
  realCountClaims.includes('14 services'), true);
check('...and does not also produce the heading-glued phantom',
  realCountClaims.includes('14 projects'), false);

// The same must hold for the template's own \resume* macros, which end a block
// for exactly the same reason \item does.
const TEX_ITEM_GLUE = [
  '\\documentclass{article}',
  '\\begin{document}',
  '\\resumeItem{Ran 6 onboarding sessions per term}',
  '\\resumeItem{Projects shipped on time}',
  '\\end{document}',
].join('\n');
check('one \\resumeItem does not run into the next',
  [...metricClaims(TEX_ITEM_GLUE)].includes('6 projects'), false);

// ── 3. `%` in HTML / markdown is still a real percent ───────────────────────
// The gate on the comment strip is "is this a LaTeX document?", so a source with
// no \documentclass / \begin{document} keeps every `%` it was written with.
const HTML_PERCENT = '<div class="job"><li>Cut latency 45% in production</li></div>';
check('a percent claim in HTML is still extracted',
  [...metricClaims(HTML_PERCENT)].includes('45%'), true);

const MD_PERCENT = '- Cut latency 45% in production, and raised coverage to 92%';
const mdClaims = [...metricClaims(MD_PERCENT)];
check('a percent claim in markdown is still extracted', mdClaims.includes('45%'), true);
check('a second percent claim on the same markdown line is still extracted',
  mdClaims.includes('92%'), true);
check('markdown text keeps its % through stripMarkup',
  stripMarkup(MD_PERCENT).includes('45%'), true);
