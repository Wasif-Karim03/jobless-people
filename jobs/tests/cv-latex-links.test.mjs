// tests/cv-latex-links.test.mjs — live-site and repo links on experience and project entries.
//
// Experience links join the italic employer row (no extra height); project links
// get their own \resumeLinks row between the heading and the bullet list, where
// its \item still lands in the OUTER list. Asserted on the rendered .tex.
import { pass, fail, ROOT, NODE, run, lastRunFailure } from './helpers.mjs';
import { mkdtempSync, writeFileSync, readFileSync, rmSync, existsSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';

console.log('\nbuild-cv-latex — entry links');

const BASE = {
  name: 'Links Test',
  contact_line: 'City, State',
  email: { url: 'links@example.com', display: 'links@example.com' },
  linkedin: { url: 'https://linkedin.com/in/test', display: 'linkedin.com/in/test' },
  github: { url: 'https://github.com/test', display: 'github.com/test' },
  skills: [{ category: 'Languages', items: 'Python' }],
};

const dir = mkdtempSync(join(tmpdir(), 'cv-latex-links-'));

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
  // Body only: the preamble defines \resumeLinks, which would satisfy every search.
  const tex = readFileSync(output, 'utf-8');
  const body = tex.indexOf('\\begin{document}');
  if (body === -1) {
    fail(`${label}: no \\begin{document} in the rendered .tex`);
    return null;
  }
  return tex.slice(body);
}

const SITE = { url: 'https://example.com', display: 'example.com' };
const REPO = { url: 'https://github.com/test/app', display: 'github.com/test/app' };

try {
  const tex = render({
    ...BASE,
    experience: [
      { role: 'Developer', company: 'R&D Studio', location: 'Remote', dates: '2025 - Present', bullets: ['Built the site'], links: [SITE, REPO] },
      { role: 'Analyst', company: 'Other Corp', location: 'Remote', dates: '2023', bullets: ['Analyzed things'] },
    ],
    projects: [
      { name: 'Archive', url: 'https://example.com', context: 'Python', dates: '2025', bullets: ['Built it'], links: [SITE, { url: '', display: 'empty' }, REPO] },
    ],
  }, 'present');

  if (tex) {
    readFileSync(join(dir, 'present.tex'), 'utf-8').includes('\\renewcommand{\\underline}[1]{\\ulinecore{#1\\vphantom{gy/}}}')
      ? pass('the preamble gives every underline one depth, so links without descenders line up')
      : fail('the uniform-depth \\underline redefinition is missing from the preamble');

    tex.includes('{R\\&D Studio $|$ \\href{https://example.com}{\\underline{example.com}} $|$ \\href{https://github.com/test/app}{\\underline{github.com/test/app}}}{Remote}')
      ? pass('experience links join the employer row, escaped company first')
      : fail(`experience links row is wrong: ${(tex.match(/\{R\\&D Studio[^\n]*/) || ['(none found)'])[0]}`);

    tex.includes('{Other Corp}{Remote}')
      ? pass('an experience entry without links keeps the plain employer row')
      : fail('employer row changed for an entry with no links');

    /\\resumeProjectHeading\n[^\n]*\n\s*\\resumeLinks\{\\href\{https:\/\/example\.com\}\{\\underline\{example\.com\}\} \$\|\$ \\href\{https:\/\/github\.com\/test\/app\}[^\n]*\}\n\s*\\resumeItemListStart/.test(tex)
      ? pass('project links render as \\resumeLinks between the heading and the bullet list')
      : fail(`project links row missing or misplaced: ${(tex.match(/\\resumeLinks[^\n]*/) || ['(none found)'])[0]}`);

    tex.includes('{\\textbf{Archive} \\emph{') && !tex.includes('\\underline{Archive}')
      ? pass('a project with a links row renders its name plain bold, not as a second link')
      : fail(`project name is still linked: ${(tex.match(/\\resumeProjectHeading\n[^\n]*/) || ['(none found)'])[0]}`);

    !tex.includes('{empty}')
      ? pass('a link with no URL is dropped')
      : fail('a link with no URL was rendered');
  }

  for (const [label, links] of [['absent', undefined], ['empty', []], ['no usable URL', [{ url: '', display: 'x' }]]]) {
    const project = { name: 'P', context: 'Python', dates: '2025', bullets: ['Did a thing'] };
    if (links !== undefined) project.links = links;
    const out = render({ ...BASE, projects: [project] }, `none-${label.replace(/\s+/g, '-')}`);
    if (!out) continue;
    !out.includes('\\resumeLinks')
      ? pass(`project links ${label}: no links row is emitted`)
      : fail(`project links ${label}: a \\resumeLinks row was emitted anyway`);
  }
} finally {
  rmSync(dir, { recursive: true, force: true });
}
