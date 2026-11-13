// tests/onboard-check.test.mjs — the personal layer's check (scripts/onboard/check.mjs) on temp roots.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { checkPersonalLayer } from '../scripts/onboard/check.mjs';
import { TRACK_TAGS, TRACK_TAG_RE } from '../lib/cv/track-tags.mjs';
import { ROOT } from './helpers.mjs';

const PROFILE = `candidate:
  full_name: "Alex Moreno"
  email: "alex@example.com"
  school: "Elmridge University"
  school_short: "Elmridge"
location:
  country: "United States"
  timezone: "America/Denver"
  authorized_in: ["United States"]
  needs_sponsorship: false
  home_words: ["Denver"]
  status_words: ["work permit"]
target_roles:
  primary: ["Data Analyst"]
tracker:
  min_score: 3.0
`;
const PROFILE_MD = '# Profile\n\n## Target Roles\nx\n\n## Writing Style\nPlain.\n\n## Your Letters\nx\n';
const CV = '# Alex Moreno\n\n## Experience\n\n### Acme\n- [data] Built the weekly orders report\n- [ref] Start date: June 2024\n';

const roots = [];
function rootWith(files) {
  const root = join(mkdtempSync(join(tmpdir(), 'onboard-')), 'root');
  roots.push(dirname(root));
  mkdirSync(root);
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  return root;
}
const complete = (over = {}) => rootWith({
  'config/profile.yml': PROFILE, 'modes/_profile.md': PROFILE_MD, 'cv.md': CV,
  'config/cv-facts.json': '{"forbidden_phrases":[],"warn_phrases":[],"allow_metrics":[],"allow_facts":[]}\n', ...over,
});

test.after(() => { for (const r of roots) rmSync(r, { recursive: true, force: true }); });

test('track tags: one closed set, and the builder\'s pattern is built from it', () => {
  assert.deepEqual(TRACK_TAGS, ['core', 'data', 'web', 'ops', 'people', 'frontend', 'swe', 'ref']);
  assert.ok(TRACK_TAG_RE.test('[frontend] Built it') && !TRACK_TAG_RE.test('[design] Built it'));
});

test('an empty root: the four files a person must have are problems', () => {
  const { problems } = checkPersonalLayer(rootWith({}));
  for (const f of ['config/profile.yml', 'modes/_profile.md', 'cv.md', 'config/cv-facts.json']) {
    assert.ok(problems.some(p => p.startsWith(f)), `${f} in ${JSON.stringify(problems)}`);
  }
});

test('a complete personal layer has no problems', () => {
  assert.deepEqual(checkPersonalLayer(complete()).problems, []);
});

test('a profile without location.authorized_in is one problem, named by its key', () => {
  const { problems } = checkPersonalLayer(complete({ 'config/profile.yml': PROFILE.replace('  authorized_in: ["United States"]\n', '') }));
  assert.deepEqual(problems, ['profile.yml: location.authorized_in']);
});

test('required keys: an empty list, a missing number and a missing false each count', () => {
  const p = PROFILE.replace('["Data Analyst"]', '[]').replace('min_score: 3.0', 'min_score: high').replace('  needs_sponsorship: false\n', '');
  assert.deepEqual(checkPersonalLayer(complete({ 'config/profile.yml': p })).problems.sort(),
    ['profile.yml: location.needs_sponsorship', 'profile.yml: target_roles.primary', 'profile.yml: tracker.min_score']);
});

test('a cv.md bullet with an unknown tag is a problem at its line', () => {
  const { problems } = checkPersonalLayer(complete({ 'cv.md': CV + '- [design] Built the style guide\n' }));
  assert.deepEqual(problems, ['cv.md:8: [design] is not a tag (core, data, web, ops, people, frontend, swe, ref)']);
});

test('_profile.md without ## Writing Style is a problem', () => {
  const { problems } = checkPersonalLayer(complete({ 'modes/_profile.md': PROFILE_MD.replace('## Writing Style\nPlain.\n\n', '') }));
  assert.deepEqual(problems, ['modes/_profile.md: no "## Writing Style"']);
});

test('voice-dna.md: present without its banned list is a problem; absent is a note', () => {
  const bad = checkPersonalLayer(complete({ 'voice-dna.md': '# VOICE DNA\n\n## 2. FORMATTING RULES\nx\n' }));
  assert.deepEqual(bad.problems, ['voice-dna.md: no "## 3. BANNED LIST"']);
  const none = checkPersonalLayer(complete());
  assert.deepEqual(none.problems, []);
  assert.ok(none.notes.some(n => n.startsWith('voice-dna.md')), JSON.stringify(none.notes));
});

test('missing optional keys are notes, not problems', () => {
  const p = PROFILE.replace('  school: "Elmridge University"\n', '').replace('  home_words: ["Denver"]\n', '').replace('  status_words: ["work permit"]\n', '');
  const { problems, notes } = checkPersonalLayer(complete({ 'config/profile.yml': p }));
  assert.deepEqual(problems, []);
  for (const k of ['candidate.school', 'location.home_words', 'location.status_words']) assert.ok(notes.some(n => n.includes(k)), k);
});

test('the CLI prints both lists and exits 1 on a problem, 0 without', () => {
  const run = (root) => spawnSync(process.execPath, [join(ROOT, 'scripts/onboard/check.mjs')], { encoding: 'utf8', env: { ...process.env, JOB_SEARCH_ROOT: root } });
  const bad = run(rootWith({}));
  assert.equal(bad.status, 1);
  assert.match(bad.stdout, /config\/profile\.yml/);
  const good = run(complete());
  assert.equal(good.status, 0, good.stdout + good.stderr);
  assert.match(good.stdout, /^No problems\./m);
});
