// tests/cv-latex-subroles.test.mjs — a second dated title under one employer.
//
// The shape this exists for is an internship that converted to a full-time
// role. Written as two `experience[]` entries it reads as two jobs at the same
// company and eats a header's worth of vertical space on a one-page CV; written
// as one entry it silently loses the intern dates, which is the part a reviewer
// checking a timeline for gaps actually looks for. `subroles` is the third
// option: one employer, one bullet list, an extra dated title line.
//
// Placement carries the meaning. The line renders BETWEEN the employer row and
// the bullet list, so the two titles stack under one employer and the bullets
// follow both (the jakegut convention). Rendered after the bullets instead, the
// italic line floats in the gap before the next employer and reads as that
// employer's heading — which is how it shipped until 2026-09-06. It uses
// \resumeSubSubheading, which emits its own \item into the OUTER
// \resumeSubHeadingListStart list; that only works while the inner bullet
// itemize is not open — emit it after \resumeItemListStart and the \item lands
// in the bullet list, rendering the second title as a bullet point. Both facts
// are invisible in a diff and obvious in a PDF, so they are asserted on the
// rendered .tex here.
//
// End-to-end through the real builder and the shipped template, because
// build-cv-latex.mjs exports nothing.
import { pass, fail, ROOT, NODE, run, lastRunFailure } from './helpers.mjs';
import { mkdtempSync, writeFileSync, readFileSync, rmSync, existsSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';

console.log('\nbuild-cv-latex — experience subroles');

const BASE = {
  name: 'Subroles Test',
  contact_line: 'City, State',
  email: { url: 'sub@example.com', display: 'sub@example.com' },
  linkedin: { url: 'https://linkedin.com/in/test', display: 'linkedin.com/in/test' },
  github: { url: 'https://github.com/test', display: 'github.com/test' },
  skills: [{ category: 'Languages', items: 'Python' }],
};

const dir = mkdtempSync(join(tmpdir(), 'cv-latex-subroles-'));

function render(payload, label) {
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
  // The document BODY only. The preamble defines \resumeSubSubheading and
  // \resumeItemListEnd with \newcommand, so a whole-file search finds the macro
  // definitions and every assertion below reads as satisfied whether or not a
  // subrole was rendered.
  const tex = readFileSync(output, 'utf-8');
  const body = tex.indexOf('\\begin{document}');
  if (body === -1) {
    fail(`${label}: no \\begin{document} in the rendered .tex`);
    return null;
  }
  return tex.slice(body);
}

try {
  const tex = render({
    ...BASE,
    experience: [
      {
        role: 'Software Engineer',
        company: 'Northwind Systems',
        location: 'Atlanta, GA',
        dates: 'Sep 2024 - Present',
        bullets: ['Shipped the ingestion service', 'Cut build time in half'],
        subroles: [
          { role: 'Software Engineering Intern', dates: 'Jun 2024 - Sep 2024' },
          // Escaped and normalized like every other text field: an ampersand is
          // a LaTeX special, and a smart apostrophe is an ATS hazard.
          { role: 'R&D Intern (Jane’s team)', dates: 'Summer 2023' },
        ],
      },
      // A second employer with no subroles, so the "absent" case is exercised
      // in the same document as the present one.
      { role: 'Analyst', company: 'Other Corp', location: 'Remote', dates: '2023', bullets: ['Analyzed things'] },
    ],
  }, 'present');

  if (tex) {
    tex.includes('\\resumeSubSubheading{Software Engineering Intern}{Jun 2024 -- Sep 2024}')
      ? pass('a subrole renders as \\resumeSubSubheading{role}{dates}')
      : fail(`subrole line missing: ${(tex.match(/\\resumeSubSubheading.*/) || ['(none found)'])[0]}`);

    tex.includes('\\resumeSubSubheading{R\\&D Intern (Jane\'s team)}{Summer 2023}')
      ? pass('subrole text is escaped and ASCII-folded like every other field')
      : fail(`subrole escaping is wrong: ${JSON.stringify((tex.match(/\\resumeSubSubheading\{R[^\n]*/) || ['(none found)'])[0])}`);

    const subs = [...tex.matchAll(/\\resumeSubSubheading\{([^}]*)\}/g)].map((m) => m[1]);
    JSON.stringify(subs) === JSON.stringify(['Software Engineering Intern', "R\\&D Intern (Jane's team)"])
      ? pass('subroles render once each, in payload order, and only for the entry that declares them')
      : fail(`unexpected subrole set: ${JSON.stringify(subs)}`);

    // Placement: after this entry's employer row and before its bullet list
    // opens. Anything else changes what the line means.
    const employerRow = tex.indexOf('{Northwind Systems}');
    const firstSub = tex.indexOf('\\resumeSubSubheading');
    const listStart = tex.indexOf('\\resumeItemListStart', employerRow);
    employerRow !== -1 && employerRow < firstSub && firstSub < listStart
      ? pass('subroles are emitted after the employer row and before \\resumeItemListStart')
      : fail(`subrole placement is wrong (employer@${employerRow}, subrole@${firstSub}, listStart@${listStart})`);

    // Every subrole line sits above the bullets: no \resumeItem{ between the
    // employer row and the last subrole line, and the bullet list opens
    // directly after it.
    const lastSub = tex.lastIndexOf('\\resumeSubSubheading');
    tex.slice(employerRow, lastSub).includes('\\resumeItem{')
      ? fail('a bullet precedes a subrole line — the second title was emitted inside the bullet list')
      : pass('no bullet precedes a subrole line');
    /\\resumeSubSubheading\{[^}]*\}\{[^}]*\}\s*\n\s*\\resumeItemListStart/.test(tex)
      ? pass('the bullet list opens directly after the last subrole line')
      : fail('the bullet list does not follow the last subrole line');
  }

  // ── Absent, empty, and junk entries ──────────────────────────────────────
  for (const [label, subroles] of [
    ['absent', undefined],
    ['an empty array', []],
    ['an array of nulls', [null]],
  ]) {
    const entry = { role: 'Engineer', company: 'Corp', location: 'Remote', dates: '2024', bullets: ['Did a thing'] };
    if (subroles !== undefined) entry.subroles = subroles;
    const out = render({ ...BASE, experience: [entry] }, `absent-${label.replace(/\s+/g, '-')}`);
    if (!out) continue;
    !out.includes('\\resumeSubSubheading')
      ? pass(`subroles ${label}: nothing is emitted`)
      : fail(`subroles ${label}: a \\resumeSubSubheading was emitted anyway`);
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
}
