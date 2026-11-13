// tests/cv-latex-dates.test.mjs — a date RANGE renders as an en dash.
//
// The jakegut layout (and sb2nov before it) writes date ranges with an en dash,
// which in LaTeX source is `--`. Payloads are authored as plain text
// ("Jun 2024 - Sep 2024"), and normalizeAscii() folds any real U+2013 the
// candidate pasted from a JD down to an ASCII hyphen for ATS safety — so by the
// time the value reaches the template, every range is a single hyphen and the
// PDF shows a hyphen where the layout expects a dash. Nothing errors; it just
// looks like sloppy typesetting on every generated CV.
//
// The fold is deliberately scoped to `dates` fields. A hyphen surrounded by
// spaces is a range in a date field and ordinary punctuation everywhere else
// ("we shipped it - twice"); widening it to bullets would be rewriting the
// candidate's prose, which is the one thing this builder must never do. Both
// halves are asserted below.
//
// End-to-end through the real builder and the shipped template, because
// build-cv-latex.mjs exports nothing.
import { pass, fail, ROOT, NODE, run, lastRunFailure } from './helpers.mjs';
import { mkdtempSync, writeFileSync, readFileSync, rmSync, existsSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';

console.log('\nbuild-cv-latex — date ranges render as en dashes');

const PAYLOAD = {
  name: 'Dates Test',
  contact_line: 'City, State',
  email: { url: 'dates@example.com', display: 'dates@example.com' },
  linkedin: { url: 'https://linkedin.com/in/test', display: 'linkedin.com/in/test' },
  github: { url: 'https://github.com/test', display: 'github.com/test' },
  education: [{ institution: 'Uni', location: 'City', degree: 'BSc', dates: 'Aug 2020 - May 2024' }],
  experience: [{
    role: 'Engineer',
    company: 'Corp',
    location: 'Remote',
    dates: 'Sep 2024 - Present',
    // Already an en dash in the source: the fold must be idempotent, not double
    // it into `---` (an em dash).
    subroles: [{ role: 'Intern', dates: 'Jun 2024 -- Sep 2024' }],
    bullets: [
      // A dash as punctuation inside a sentence. Must survive as a hyphen.
      'Ran the migration - twice - without downtime',
      'Owned the on-call rotation end-to-end',
    ],
  }],
  projects: [{
    name: 'Archive',
    context: 'Python',
    // No spaces around the hyphen: not the range shape, left alone. Narrow on
    // purpose — the spaces are the signal.
    dates: '2023-2024',
    bullets: ['Built a thing'],
  }],
  skills: [{ category: 'Languages', items: 'Python' }],
};

const dir = mkdtempSync(join(tmpdir(), 'cv-latex-dates-'));
try {
  const input = join(dir, 'dates.json');
  const output = join(dir, 'dates.tex');
  writeFileSync(input, JSON.stringify(PAYLOAD));

  if (run(NODE, [join(ROOT, 'scripts/cv/build-cv-latex.mjs'), input, output]) === null) {
    const f = lastRunFailure();
    fail(`build-cv-latex.mjs crashed (exit ${f?.status}) - ${(f?.stderr || '').trim().split('\n').pop()}`);
  } else if (!existsSync(output)) {
    fail('scripts/cv/build-cv-latex.mjs exited 0 but wrote no output file');
  } else {
    const tex = readFileSync(output, 'utf-8');

    const FOLDED = [
      ['experience dates', '{Engineer}{Sep 2024 -- Present}'],
      ['education dates', '{BSc}{Aug 2020 -- May 2024}'],
    ];
    for (const [what, needle] of FOLDED) {
      tex.includes(needle)
        ? pass(`${what} render with a LaTeX en dash`)
        : fail(`${what} did not get the en dash — expected ${JSON.stringify(needle)}`);
    }

    // Asserted on the rendered line itself rather than "no `---` anywhere": the
    // template's own comment rules are drawn with runs of hyphens.
    const subroleLine = (tex.match(/\\resumeSubSubheading\{Intern\}\{[^}]*\}/) || ['(none found)'])[0];
    subroleLine === '\\resumeSubSubheading{Intern}{Jun 2024 -- Sep 2024}'
      ? pass('an already-folded range is left alone (the fold is idempotent)')
      : fail(`the fold ran twice on an already-folded range: ${subroleLine}`);

    tex.includes('{2023-2024}')
      ? pass('a hyphen with no surrounding spaces is not treated as a range')
      : fail(`the unspaced hyphen in a project date was rewritten: ${(tex.match(/\{2023[^}]*\}/) || ['(none)'])[0]}`);

    // The other half of the scope: prose is never touched.
    tex.includes('Ran the migration - twice - without downtime')
      ? pass('a spaced hyphen inside a bullet stays a hyphen')
      : fail('a bullet\'s punctuation dash was rewritten as an en dash');

    tex.includes('Owned the on-call rotation end-to-end')
      ? pass('hyphenated words inside a bullet are untouched')
      : fail('a hyphenated word inside a bullet was rewritten');
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
}
