// A hunt, dry, end to end on a fixture board (docs/hunt.md): scan → found.tsv → seen → add with the
// report → posting → resume and letter built in data/work/<n>/ and filed under their fixed names →
// the store is sound and the next scan lets the posting go. The evaluation itself is the agent's: the
// report here stands in for one. No network; LaTeX and Chromium run for real.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { NODE, ROOT, rmSync } from './helpers.mjs';
import { readFound } from '../scripts/scan/scan.mjs';

const FIX = join(ROOT, 'tests', 'fixtures', 'hunt');
const URL = 'https://boards.example.com/fixture/1001';

function hasLatex() {
  for (const engine of ['tectonic', 'pdflatex']) {
    try { execFileSync(engine, ['--version'], { stdio: 'pipe' }); return true; } catch { /* not on PATH */ }
  }
  return false;
}

test('scan → evaluate → resume → folder, on one fixture posting', { timeout: 240000 }, (t) => {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'hunt-dry-')));
  const env = { ...process.env, JOB_SEARCH_ROOT: root };
  const node = (args, opts = {}) => execFileSync(NODE, args, { cwd: root, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], ...opts });
  const job = (...args) => node([join(ROOT, 'bin', 'job.mjs'), ...args]).trim();
  try {
    mkdirSync(join(root, 'config'));
    writeFileSync(join(root, 'config', 'portals.yml'), `title_filter:\n  positive:\n    - "Strategic Finance"\ntracked_companies:\n  - name: Fixture Defense\n    careers_url: https://boards.example.com/fixture\n    parser:\n      command: node\n      script: tests/fixtures/three-city-board.mjs\n`);

    // Scan: one new posting (the other two cities share its company and role).
    node([join(ROOT, 'scripts', 'scan', 'scan.mjs')]);
    const found = readFound(join(root, 'data', 'scan', 'found.tsv'));
    assert.deepEqual(found.map(r => [r.url, r.company, r.title]), [[URL, 'Fixture Defense', 'Strategic Finance Manager']]);

    // Evaluate: not seen, then added with its report; the posting filed.
    const row = found[0];
    assert.equal(job('seen', row.url, '--company', row.company, '--role', row.title), 'not seen');
    const added = JSON.parse(job('add', '--url', row.url, '--company', row.company, '--role', row.title, '--report', join(FIX, 'report.md'),
      '--posted', '2026-10-30', '--location', row.location, '--json').split('\n').at(-1));
    assert.equal(added.num, 1);
    assert.deepEqual([added.job.score, added.job.decision], [4.1, 'apply']);
    job('file', '1', 'posting', join(FIX, 'posting.md'));
    assert.match(job('seen', row.url), /^#1 in data\/jobs\//);

    // Resume and letter, built in data/work/1/ and filed.
    const work = join(root, 'data', 'work', '1');
    mkdirSync(work, { recursive: true });
    copyFileSync(join(FIX, 'resume.json'), join(work, 'resume.json'));
    node([join(ROOT, 'scripts', 'cv', 'build-cv-latex.mjs'), join(work, 'resume.json'), join(work, 'resume.tex')]);
    job('file', '1', 'resume', join(work, 'resume.json'));
    job('file', '1', 'resume', join(work, 'resume.tex'));
    if (hasLatex()) {
      const compiled = JSON.parse(node([join(ROOT, 'scripts', 'cv', 'generate-latex.mjs'), join(work, 'resume.tex'), join(work, 'resume.pdf')]));
      assert.equal(compiled.pages, 1);
      job('file', '1', 'resume', join(work, 'resume.pdf'));
    } else {
      t.diagnostic('no LaTeX engine on PATH: resume.pdf not built');
    }
    const letter = readFileSync(join(ROOT, 'templates', 'cover-letter-template.html'), 'utf8')
      .replace(/\{\{([A-Z_]+)\}\}/g, (_, k) => ({ NAME: 'Test Candidate', ROLE_TITLE: 'Strategic Finance Manager', OPENING: 'I build operating models.' })[k] ?? '');
    writeFileSync(join(work, 'letter.html'), letter);
    node([join(ROOT, 'scripts', 'cv', 'generate-pdf.mjs'), join(work, 'letter.html'), join(work, 'letter.pdf')], { timeout: 60000 });
    job('file', '1', 'letter', join(work, 'letter.html'));
    job('file', '1', 'letter', join(work, 'letter.pdf'));

    // The folder holds the fixed names; the store is sound.
    const shown = JSON.parse(job('show', '1', '--json').split('\n').at(-1));
    assert.deepEqual(shown.job.files, { report: true, posting: true, resume: hasLatex(), letter: true });
    for (const f of ['job.json', 'report.md', 'posting.md', 'resume.json', 'resume.tex', 'letter.html', 'letter.pdf']) {
      assert.ok(existsSync(join(root, 'data', 'jobs', '1', f)), f);
    }
    assert.match(job('check'), /the store is sound/);

    // The next scan knows it: found.tsv lets it go.
    node([join(ROOT, 'scripts', 'scan', 'scan.mjs')]);
    assert.deepEqual(readFound(join(root, 'data', 'scan', 'found.tsv')), []);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
