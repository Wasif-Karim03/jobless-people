// tests/cv-latex-header.test.mjs — the CV header line: the optional portfolio
// link, and the separator that holds the whole line together.
//
// Two bugs live here, and neither one announces itself:
//
//   1. **A dangling separator.** An optional item cannot be dropped by template
//      substitution alone — blanking `{{PORTFOLIO_LINK}}` would leave the `$|$`
//      that followed it, so a candidate with no portfolio ships a header reading
//      "email | | linkedin". The builder therefore emits the item AND its
//      trailing separator as one string, or nothing at all. That contract is
//      only visible from the rendered bytes, which is what this file asserts.
//   2. **A header that wraps.** Six items (city, phone, email, portfolio,
//      LinkedIn, GitHub) overrun \textwidth with the interword ` $|$ ` this
//      template used to carry, and the header takes a second line — a line of
//      body text on a one-page CV. The thin-space form `\,$|$\,` fits, but only
//      if TeX is also stopped from turning each source newline into an ordinary
//      space: hence the `%` at the end of every header line. Drop either half
//      and the header still renders, still looks plausible in the .tex, and
//      wraps again in the PDF.
//
// The payload's `contact_line` is plain text with its own bars ("Atlanta, GA |
// (555) 010-0100"). Those go through the same separator, because escapeLatex()
// renders a bare `|` as \textbar{} — a visibly different glyph — and one header
// line with two kinds of bar reads as a rendering fault.
//
// End-to-end through the real builder and the shipped template, because
// build-cv-latex.mjs exports nothing.
import { pass, fail, ROOT, NODE, run, lastRunFailure } from './helpers.mjs';
import { mkdtempSync, writeFileSync, readFileSync, rmSync, existsSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';

console.log('\nbuild-cv-latex — header: portfolio link and separators');

const SEP = '\\,$|$\\,';

const BASE = {
  name: 'Header Test',
  contact_line: 'Atlanta, GA | (555) 010-0100',
  email: { url: 'header@example.com', display: 'header@example.com' },
  linkedin: { url: 'https://linkedin.com/in/test', display: 'linkedin.com/in/test' },
  github: { url: 'https://github.com/test', display: 'github.com/test' },
  experience: [{ role: 'Engineer', company: 'Corp', location: 'Remote', dates: '2024', bullets: ['Did a thing'] }],
  skills: [{ category: 'Languages', items: 'Python' }],
};

const dir = mkdtempSync(join(tmpdir(), 'cv-latex-header-'));

/**
 * Render a payload and return the heading block with LaTeX comment lines
 * removed, or null when the builder failed.
 *
 * The comments are dropped because the template documents the separator change
 * in prose — the old ` $|$ ` spelling appears there deliberately, and a naive
 * search for it would match the explanation rather than the code.
 */
function renderHeader(payload, label) {
  const input = join(dir, `${label}.json`);
  const output = join(dir, `${label}.tex`);
  writeFileSync(input, JSON.stringify(payload));
  if (run(NODE, [join(ROOT, 'scripts/cv/build-cv-latex.mjs'), input, output]) === null) {
    const f = lastRunFailure();
    fail(`build-cv-latex.mjs crashed for ${label} (exit ${f?.status}) - ${(f?.stderr || '').trim().split('\n').pop()}`);
    return null;
  }
  if (!existsSync(output)) {
    fail(`scripts/cv/build-cv-latex.mjs exited 0 but wrote no output file for ${label}`);
    return null;
  }
  const tex = readFileSync(output, 'utf-8');
  const start = tex.indexOf('\\begin{center}');
  const end = tex.indexOf('\\end{center}');
  if (start === -1 || end === -1) {
    fail(`${label}: no \\begin{center} heading block in the rendered .tex`);
    return null;
  }
  return tex.slice(start, end).split('\n').filter((line) => !/^\s*%/.test(line)).join('\n');
}

try {
  // ── With a portfolio ─────────────────────────────────────────────────────
  const withLink = renderHeader({ ...BASE, portfolio: { url: 'https://testperson.dev', display: 'testperson.dev' } }, 'with');
  if (withLink) {
    const PORTFOLIO = '\\href{https://testperson.dev}{\\underline{testperson.dev}}';
    withLink.includes(PORTFOLIO)
      ? pass('a portfolio link renders as \\href{url}{\\underline{display}}')
      : fail(`portfolio link missing from the header: ${withLink}`);

    // Position, not just presence: between the email and LinkedIn, per the
    // template's item order.
    const emailAt = withLink.indexOf('header@example.com}');
    const portfolioAt = withLink.indexOf(PORTFOLIO);
    const linkedinAt = withLink.indexOf('linkedin.com/in/test}');
    emailAt !== -1 && emailAt < portfolioAt && portfolioAt < linkedinAt
      ? pass('the portfolio link sits between the email and the LinkedIn link')
      : fail(`portfolio link is in the wrong position (email@${emailAt}, portfolio@${portfolioAt}, linkedin@${linkedinAt})`);

    // Six items, five separators: one inside contact_line, four between items.
    const seps = withLink.split(SEP).length - 1;
    seps === 5
      ? pass('six header items are joined by exactly five separators')
      : fail(`expected 5 separators with a portfolio link, found ${seps}`);
  }

  // ── Without a portfolio ──────────────────────────────────────────────────
  // Three shapes of "absent", because only one of them is the missing key: a
  // payload built from a profile that has the field but leaves it blank is the
  // common case, and an empty string must not render `\href{}{...}`.
  for (const [label, portfolio] of [
    ['absent', undefined],
    ['an empty object', {}],
    ['an empty url', { url: '', display: 'testperson.dev' }],
  ]) {
    const payload = { ...BASE };
    if (portfolio !== undefined) payload.portfolio = portfolio;
    const header = renderHeader(payload, `without-${label.replace(/\s+/g, '-')}`);
    if (!header) continue;

    !header.includes('\\href{}')
      ? pass(`portfolio ${label}: no empty \\href is emitted`)
      : fail(`portfolio ${label}: an empty \\href{} reached the header`);

    // The dangling-separator bug, stated directly: two separators in a row.
    !header.includes(`${SEP}${SEP}`)
      ? pass(`portfolio ${label}: no doubled separator is left behind`)
      : fail(`portfolio ${label}: a dangling separator survived — ${header}`);

    const seps = header.split(SEP).length - 1;
    seps === 4
      ? pass(`portfolio ${label}: five header items are joined by exactly four separators`)
      : fail(`portfolio ${label}: expected 4 separators, found ${seps}`);
  }

  // ── The separator itself ─────────────────────────────────────────────────
  const header = renderHeader(BASE, 'separators');
  if (header) {
    // contact_line's own bars are the SAME object as the template's, so the
    // line does not mix \textbar{} with $|$.
    header.includes(`Atlanta, GA${SEP}(555) 010-0100`)
      ? pass("contact_line's plain-text bars render as header separators")
      : fail(`contact_line bars were not converted: ${header}`);

    !header.includes('\\textbar{}')
      ? pass('no \\textbar{} glyph is left on the header line')
      : fail(`a \\textbar{} bar survived on the header line: ${header}`);

    // The interword form is what wrapped the header. Comments are already
    // stripped, so any hit here is real markup.
    !/ \$\|\$ /.test(header)
      ? pass('the header carries no interword " $|$ " separator')
      : fail(`the header still uses the interword separator: ${header}`);

    // Half the fix. Without the trailing `%` TeX adds an interword space on top
    // of each thin space, making the separators wider than the ones replaced.
    const unswallowed = header.split('\n').filter((l) => l.includes(SEP) && !l.trimEnd().endsWith('%'));
    unswallowed.length === 0
      ? pass('every separator line ends with % so the newline adds no extra space')
      : fail(`header line(s) leak an interword space: ${JSON.stringify(unswallowed)}`);
  }

  // A bar the candidate wrote inside a segment is a character, not a separator,
  // and must survive as the OT1-safe \textbar{}.
  const inWord = renderHeader({ ...BASE, contact_line: 'Atlanta, GA | he|him' }, 'inword');
  if (inWord) {
    inWord.includes('he\\textbar{}him') && inWord.includes(`Atlanta, GA${SEP}he`)
      ? pass('a bar with no surrounding spaces stays \\textbar{} while the separator is converted')
      : fail(`in-word bar handling is wrong: ${inWord}`);
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
}
