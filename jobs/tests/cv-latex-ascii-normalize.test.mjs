// tests/cv-latex-ascii-normalize.test.mjs — the LaTeX twin of the ATS Unicode
// fold (normalizeTextForATS in generate-pdf.mjs).
//
// generate-pdf.mjs has folded em/en dashes, smart quotes, ellipses, zero-width
// characters, nbsp, arrows, middot/bullet glyphs and the two unambiguous
// currency symbols to ASCII since issue #1, because ATS text extractors mangle
// or drop them. build-cv-latex.mjs had no equivalent, so ONE payload produced
// two different documents: an ATS-safe hyphen through the HTML path and a raw
// U+2014 through the LaTeX one — which pdfLaTeX's OT1 encoding then rendered as
// the wrong glyph or dropped outright. With `.tex` the canonical render path,
// the unsafe half is now the one that ships.
//
// End-to-end through the real builder and the shipped template, because
// build-cv-latex.mjs exports nothing.
//
// The fold covers EVERY payload string, not just bullets — a smart quote in a
// company name or a middot in the contact line reaches the PDF the same way a
// bullet does — so the fixture puts a folded character in each kind of field
// and the sweep at the end asserts none of them survived anywhere in the .tex.
import { pass, fail, ROOT, NODE, run, lastRunFailure } from './helpers.mjs';
import { mkdtempSync, writeFileSync, readFileSync, rmSync, existsSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';

console.log('\nbuild-cv-latex — ASCII normalization for ATS');

const PAYLOAD = {
  // Header fields: not bullets, and still folded.
  name: 'Jane’s Test Candidate',
  contact_line: 'San Francisco, CA · +1 415 555 0100 • Remote',
  email: { url: 'jane@example.com', display: 'jane@example.com' },
  linkedin: { url: 'https://linkedin.com/in/test', display: 'linkedin.com/in/test' },
  github: { url: 'https://github.com/test', display: 'github.com/test' },
  education: [{
    institution: 'Test–University',
    location: 'City, State',
    degree: 'B.S. Computer Science',
    dates: '2020 – 2024',
    coursework: ['Distributed Systems… and more'],
  }],
  experience: [{
    role: 'Data — Engineer',
    company: 'Acme Corp — an “award-winning” startup',
    location: 'Remote',
    dates: 'Jun. 2024 – Present',
    bullets: [
      'Cut p99 latency 840 ms → 120 ms across 14 services',
      'Ingested data ← the warehouse; throughput ↑ and cost ↓',
      'Merged two ledgers into one schema · checked by hand',
      'Ran the ‘beta’ rollout… then the “full” one​',
      'Managed a €2M budget and a £500k contingency',
      'Backfilled the 2019–2024 archive in one pass',
    ],
  }],
  projects: [{
    name: 'The Archive',
    context: 'Python, Postgres — pgvector',
    dates: '2025 – Present',
    bullets: ['Built a production archive — decades of a newspaper'],
  }],
  awards: [{ title: 'Dean’s List', org: 'Test University', year: '2023' }],
  skills: [{ category: 'Data & Analytics', items: 'PostgreSQL · SQLite · pgvector' }],
};

// Every character the fold is responsible for. If one of these reaches the .tex
// the CV is shipping a glyph the HTML twin would have removed.
const MUST_NOT_SURVIVE = [
  ['em dash', '—'],
  ['en dash', '–'],
  ['left double quote', '“'],
  ['right double quote', '”'],
  ['left single quote', '‘'],
  ['right single quote', '’'],
  ['ellipsis', '…'],
  ['zero-width space', '​'],
  ['non-breaking space', ' '],
  ['right arrow', '→'],
  ['left arrow', '←'],
  ['up arrow', '↑'],
  ['down arrow', '↓'],
  ['middot', '·'],
  ['bullet glyph', '•'],
  ['euro sign', '€'],
  ['pound sign', '£'],
];

const dir = mkdtempSync(join(tmpdir(), 'cv-latex-ascii-'));
try {
  const input = join(dir, 'ascii.json');
  const output = join(dir, 'ascii.tex');
  writeFileSync(input, JSON.stringify(PAYLOAD));

  if (run(NODE, [join(ROOT, 'scripts/cv/build-cv-latex.mjs'), input, output]) === null) {
    const f = lastRunFailure();
    fail(`build-cv-latex.mjs crashed (exit ${f?.status}) - ${(f?.stderr || '').trim().split('\n').pop()}`);
  } else if (!existsSync(output)) {
    fail('scripts/cv/build-cv-latex.mjs exited 0 but wrote no output file');
  } else {
    const tex = readFileSync(output, 'utf-8');

    for (const [what, ch] of MUST_NOT_SURVIVE) {
      tex.includes(ch)
        ? fail(`${what} (U+${ch.codePointAt(0).toString(16).toUpperCase().padStart(4, '0')}) survived into the .tex`)
        : pass(`${what} is folded before it reaches the .tex`);
    }

    // What each one became, so a fold that merely DELETED the character (which
    // would also satisfy the sweep above) fails here. The replacements match
    // generate-pdf.mjs exactly — the two twins must agree or one payload still
    // yields two documents.
    const checks = [
      ['an em dash becomes a hyphen', 'Data - Engineer'],
      // In a BULLET, where the date-range fold below does not reach.
      ['an en dash becomes a hyphen', 'Backfilled the 2019-2024 archive'],
      // In a `dates` field it goes one step further: the ASCII hyphen the fold
      // produces is then rendered as the layout's en dash, `--`. Scoped to date
      // fields only — see tests/cv-latex-dates.test.mjs.
      ['a date range ends up as a LaTeX en dash', 'Jun. 2024 -- Present'],
      ['smart double quotes become straight quotes', 'an "award-winning" startup'],
      ['a smart apostrophe becomes a straight one', "Jane's Test Candidate"],
      ['an ellipsis becomes three dots', 'Distributed Systems... and more'],
      ['a right arrow is spelled out', '840 ms to 120 ms'],
      ['a left arrow is spelled out', 'data from the warehouse'],
      ['vertical arrows collapse to a space', 'throughput and cost'],
      // The middot becomes ' | ', and escapeLatex then makes the pipe OT1-safe.
      ['a middot becomes an escaped pipe', 'schema \\textbar{} checked by hand'],
      ['the euro sign is spelled out', 'EUR 2M budget'],
      ['the pound sign is spelled out', 'GBP 500k contingency'],
      // Non-bullet fields go through the same fold. The contact line then goes
      // one step further than a bullet does: its ` | ` separators (here, folded
      // from middots) are promoted to the header's own `\,$|$\,` so the line
      // does not mix two kinds of bar. See tests/cv-latex-header.test.mjs.
      ['the contact line is folded too', 'San Francisco, CA\\,$|$\\,+1 415 555 0100\\,$|$\\,Remote'],
      ['an award title is folded too', "Dean's List"],
      ['a skills line is folded too', 'PostgreSQL \\textbar{} SQLite \\textbar{} pgvector'],
      ['an nbsp becomes a normal space', 'The Archive'],
    ];
    for (const [what, needle] of checks) {
      tex.includes(needle)
        ? pass(what)
        : fail(`${what} — expected to find ${JSON.stringify(needle)} in the .tex`);
    }

    // The fold runs BEFORE escaping and must not disturb it: a bold span still
    // renders, and LaTeX specials in the payload are still neutralised.
    tex.includes('\\&')
      ? pass('LaTeX escaping still runs after the fold (skills category keeps its \\&)')
      : fail('the ampersand in the skills category was not escaped');
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
}
