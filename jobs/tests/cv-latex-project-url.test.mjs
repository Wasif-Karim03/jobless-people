// tests/cv-latex-project-url.test.mjs — an optional `projects[].url` turns the
// project name into a link.
//
// The field existed but was undocumented and untested, and it rendered
// `\href{url}{\textbf{Name}}` — bold, clickable, and with nothing on the printed
// page saying so. A CV is read on paper and as a PDF in an ATS viewer at least
// as often as it is clicked, so a link that is invisible until hovered is a link
// the reviewer never learns about. Nesting it the other way,
// `\textbf{\href{url}{\underline{Name}}}`, matches the header links exactly:
// same weight, same underline, same affordance.
//
// The no-url branch matters just as much. Most projects have no repo to point
// at, and a builder that started emitting `\href{}{...}` for them would compile
// to a broken link on every CV.
//
// End-to-end through the real builder and the shipped template, because
// build-cv-latex.mjs exports nothing.
import { pass, fail, ROOT, NODE, run, lastRunFailure } from './helpers.mjs';
import { mkdtempSync, writeFileSync, readFileSync, rmSync, existsSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';

console.log('\nbuild-cv-latex — project name links');

const BASE = {
  name: 'Project URL Test',
  contact_line: 'City, State',
  email: { url: 'proj@example.com', display: 'proj@example.com' },
  linkedin: { url: 'https://linkedin.com/in/test', display: 'linkedin.com/in/test' },
  github: { url: 'https://github.com/test', display: 'github.com/test' },
  experience: [{ role: 'Engineer', company: 'Corp', location: 'Remote', dates: '2024', bullets: ['Did a thing'] }],
  skills: [{ category: 'Languages', items: 'Python' }],
};

const dir = mkdtempSync(join(tmpdir(), 'cv-latex-project-url-'));

function render(projects, label) {
  const input = join(dir, `${label}.json`);
  const output = join(dir, `${label}.tex`);
  writeFileSync(input, JSON.stringify({ ...BASE, projects }));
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
  // Body only: the preamble defines \resumeProjectHeading with \newcommand.
  return tex.slice(tex.indexOf('\\begin{document}'));
}

try {
  // ── With a url ───────────────────────────────────────────────────────────
  // The name carries a LaTeX special and the URL carries an underscore, so this
  // also pins the asymmetry: the NAME is escaped as text, the URL is not.
  const linked = render([{
    name: 'R&D Archive',
    url: 'https://example.com/a_b',
    context: 'Python',
    dates: '2025',
    bullets: ['Built a thing'],
  }], 'linked');

  if (linked) {
    const EXPECTED = '\\textbf{\\href{https://example.com/a_b}{\\underline{R\\&D Archive}}}';
    linked.includes(EXPECTED)
      ? pass('a project url renders as \\textbf{\\href{url}{\\underline{Name}}}')
      : fail(`project link shape is wrong: ${(linked.match(/\\resumeProjectHeading[\s\S]{0,120}/) || ['(not found)'])[0]}`);

    // Nesting, stated as its own assertion so a regression names itself: \href
    // on the OUTSIDE is the shape this replaced, and it renders without the
    // underline.
    !linked.includes('\\href{https://example.com/a_b}{\\textbf{')
      ? pass('the \\href is nested inside the \\textbf, not wrapped around it')
      : fail('the project link reverted to \\href{url}{\\textbf{Name}} — the underline is gone');

    linked.includes('a_b') && !linked.includes('a\\_b')
      ? pass('the url is passed through unescaped while the name is escaped')
      : fail('the project url was LaTeX-escaped');
  }

  // ── Without a url ────────────────────────────────────────────────────────
  for (const [label, url] of [['absent', undefined], ['an empty string', '']]) {
    const project = { name: 'R&D Archive', context: 'Python', dates: '2025', bullets: ['Built a thing'] };
    if (url !== undefined) project.url = url;
    const plain = render([project], `plain-${label.replace(/\s+/g, '-')}`);
    if (!plain) continue;

    plain.includes('{\\textbf{R\\&D Archive} \\emph{$|$ Python}}')
      ? pass(`url ${label}: the project name renders as plain \\textbf{Name}`)
      : fail(`url ${label}: unexpected project heading: ${(plain.match(/\\resumeProjectHeading[\s\S]{0,120}/) || ['(not found)'])[0]}`);

    // No stray link, and specifically no empty one.
    const projectsSection = plain.slice(plain.indexOf('\\section{Projects}'), plain.indexOf('\\section{Education}'));
    !/\\href/.test(projectsSection)
      ? pass(`url ${label}: no \\href is emitted in the Projects section`)
      : fail(`url ${label}: an \\href reached the Projects section: ${projectsSection}`);
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
}
