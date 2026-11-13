// tests/apply-brief.test.mjs — the answer brief begin prints (lib/apply/brief.mjs): everything on file but their CV, which
// a question that needs it gets by form.mjs brief <#> cv (November 1: 11k of the brief's 22k characters, re-read on
// every turn of a run); brief <#> alone still prints all of it.
import { pass, fail } from './helpers.mjs';
import assert from 'node:assert';
import { join } from 'path';
import { mkdirSync, writeFileSync, rmSync } from 'fs';
import { spawnSync } from 'child_process';
import { makeRoot } from './fixtures/jobs-env.mjs';
import { briefOf, cvOf, profileBlocks } from '../lib/apply/brief.mjs';

const ok = (name, fn) => { try { fn(); pass(name); } catch (e) { fail(`${name} — ${e.message}`); } };
const root = makeRoot();
const CV = `# Ada Lovelace\n\n## Professional Experience\n${'- Built the analytical engine notes, line after line.\n'.repeat(120)}`;
const form = (...args) => spawnSync(process.execPath, ['scripts/apply/form.mjs', ...args], {
  env: { ...process.env, JOB_SEARCH_ROOT: root, APPLY_CDP_PORT: '1', MORROW_PIECE: '', MORROW_RUN: '' }, encoding: 'utf8', timeout: 20000,
});

try {
  mkdirSync(join(root, 'config'), { recursive: true });
  writeFileSync(join(root, 'config', 'profile.yml'), 'candidate:\n  full_name: "Ada Lovelace"\n  email: "ada@example.com"\n');
  writeFileSync(join(root, 'cv.md'), CV);
  const job = { num: 7, report: null };
  const short = briefOf(job, {}, { root, cv: false });
  const full = briefOf(job, {}, { root });
  ok('brief for begin: the profile and their files, the CV left for one line that says how to get it', () => {
    assert.match(short, /Ada Lovelace/);
    assert.match(short, /## Files for this job/);
    assert.doesNotMatch(short, /analytical engine/);
    assert.match(short, /^Work history, projects, education and skills, for the questions that need them: node scripts\/apply\/form\.mjs brief 7 cv$/m);
    assert.ok(short.length < full.length - 5000, `${short.length} against ${full.length}`);
  });
  ok('profile: a block\'s rule comments print; the record block at the end, with no key under it, never does', () => {
    const text = 'candidate:\n  # NOT their address on any form.\n  city: "Boulder"\ncv:\n  x: 1\n\n# ── For the record ──\n# candidate.mailing_address: added 2026-07-15. Verified: ZIP 99999.\n';
    assert.equal(profileBlocks(text), 'candidate:\n  # NOT their address on any form.\n  city: "Boulder"');
  });
  ok('brief in full keeps the CV, as before', () => assert.ok(full.endsWith(cvOf({ root }))));
  let r = form('brief', '7', 'cv');
  ok('form brief <#> cv: their CV alone', () => {
    assert.equal(r.status, 0, r.stderr);
    assert.ok(r.stdout.startsWith('## The CV (cv.md)\n# Ada Lovelace'));
    assert.doesNotMatch(r.stdout, /## Profile/);
  });
  r = form('brief', '7');
  ok('form brief <#>: everything on file, the CV with it', () => {
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /## Profile[\s\S]*## The CV \(cv\.md\)[\s\S]*analytical engine/);
  });
} finally {
  rmSync(root, { recursive: true, force: true });
}
