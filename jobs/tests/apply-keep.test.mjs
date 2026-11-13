// tests/apply-keep.test.mjs — answers kept with each job (lib/apply/kept.mjs).
import { pass, fail } from './helpers.mjs';
import assert from 'node:assert';
import { mkdtempSync, writeFileSync, rmSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { keepAnswer, flagAnswer, overridesFrom, writeRun } from '../lib/apply/kept.mjs';
import { loadLearned } from '../lib/apply/answers.mjs';
import { makeRoot } from './fixtures/jobs-env.mjs';

const ok = (name, fn) => { try { fn(); pass(name); } catch (e) { fail(`${name} — ${e.message}`); } };

console.log('\napply keep — kept answers');

ok('keep stores by normalized label', () => {
  const run = { events: [] };
  keepAnswer(run, 'Pronouns *', 'she/her');
  keepAnswer(run, 'pronouns:', 'they/them');
  assert.deepEqual(Object.keys(run.answers), ['pronouns']);
  assert.equal(run.answers.pronouns.value, 'they/them');
  assert.equal(run.answers.pronouns.label, 'pronouns:');
  assert.deepEqual(overridesFrom(run), { pronouns: 'they/them' });
});

ok('drafted is unconfirmed, you is confirmed', () => {
  const run = {};
  keepAnswer(run, 'Why us?', 'draft', { source: 'drafted' });
  keepAnswer(run, 'Pronouns', 'he/him');
  assert.equal(run.answers['why us'].confirmed, false);
  assert.equal(run.answers['why us'].source, 'drafted');
  assert.equal(run.answers.pronouns.confirmed, true);
  assert.equal(run.answers.pronouns.source, 'you');
  assert.ok(!Number.isNaN(Date.parse(run.answers.pronouns.at)));
});

ok('rewritten keeps yours, through two rewrites, unconfirmed', () => {
  const run = {};
  keepAnswer(run, 'Why us?', 'my words');
  keepAnswer(run, 'Why us?', 'rewrite one', { source: 'rewritten' });
  assert.equal(run.answers['why us'].source, 'rewritten');
  assert.equal(run.answers['why us'].yours, 'my words');
  assert.equal(run.answers['why us'].confirmed, false);
  keepAnswer(run, 'why us', 'rewrite two', { source: 'rewritten' });
  assert.equal(run.answers['why us'].value, 'rewrite two');
  assert.equal(run.answers['why us'].yours, 'my words');
  keepAnswer(run, 'Why us?', 'my words', { source: 'you' });
  assert.equal(run.answers['why us'].yours, undefined, 'use what I wrote drops the rewrite');
});

ok('rewritten is refused with nothing of the candidate\'s kept', () => {
  const run = {};
  assert.throws(() => keepAnswer(run, 'Why us?', 'x', { source: 'rewritten' }), /nothing of the candidate's to rewrite/);
  keepAnswer(run, 'Why us?', 'draft', { source: 'drafted' });
  assert.throws(() => keepAnswer(run, 'Why us?', 'x', { source: 'rewritten' }), /nothing of the candidate's to rewrite/);
  assert.equal(run.answers['why us'].value, 'draft', 'nothing changed');
});

const F = { what: 'it refuses to answer', why: 'Recruiters usually stop reading here.', suggestion: 'A full answer.' };

ok('flag sets what, why, suggestion and a time on a you answer, leaving its at', () => {
  const run = {};
  keepAnswer(run, 'Why us?', 'no');
  const at = run.answers['why us'].at;
  flagAnswer(run, 'why us', F);
  const fl = run.answers['why us'].flag;
  assert.deepEqual({ what: fl.what, why: fl.why, suggestion: fl.suggestion }, F);
  assert.ok(!Number.isNaN(Date.parse(fl.at)));
  assert.equal(run.answers['why us'].at, at, 'the entry keeps its own at');
  assert.equal(run.answers['why us'].value, 'no');
});

ok('flag is refused on drafted, rewritten, profile and missing answers', () => {
  const run = {};
  keepAnswer(run, 'A', 'x', { source: 'drafted' });
  keepAnswer(run, 'B', 'mine');
  keepAnswer(run, 'B', 'better', { source: 'rewritten' });
  run.answers.c = { label: 'C', value: 'v', source: 'profile', at: 'a' };
  for (const l of ['A', 'B', 'C', 'Nope']) assert.throws(() => flagAnswer(run, l, F), /only the candidate's own answers are flagged/, l);
  assert.equal(run.answers.a.flag, undefined);
  assert.throws(() => flagAnswer({}, 'X', F), /only the candidate's own answers/);
});

ok('flag is refused when what, why or the suggestion is empty', () => {
  const run = {};
  keepAnswer(run, 'Why us?', 'no');
  for (const k of ['what', 'why', 'suggestion']) {
    assert.throws(() => flagAnswer(run, 'Why us?', { ...F, [k]: '  ' }), /a flag needs what, why and a suggestion/, k);
    assert.throws(() => flagAnswer(run, 'Why us?', { ...F, [k]: undefined }), /a flag needs/, k);
  }
  assert.equal(run.answers['why us'].flag, undefined);
});

ok('a later keep clears the flag', () => {
  const run = {};
  keepAnswer(run, 'Why us?', 'no');
  flagAnswer(run, 'Why us?', F);
  keepAnswer(run, 'Why us?', 'no');
  assert.equal(run.answers['why us'].flag, undefined);
  flagAnswer(run, 'Why us?', F);
  keepAnswer(run, 'Why us?', 'x', { source: 'drafted' });
  assert.equal(run.answers['why us'].flag, undefined);
});

ok('--every also learns', () => {
  const root = mkdtempSync(join(tmpdir(), 'apply-keep-test-'));
  try {
    keepAnswer({}, 'Pronouns *', 'he/him', { every: true, root });
    assert.equal(loadLearned(root).get('pronouns'), 'he/him');
    keepAnswer({}, 'Nickname', 'Al', { root });
    assert.equal(loadLearned(root).get('nickname'), undefined, 'without every nothing is learned');
  } finally { rmSync(root, { recursive: true, force: true }); }
});

ok('saveRun keeps a newer kept answer written meanwhile', () => {
  const root = makeRoot();
  const file = join(root, 'data', 'jobs', '9', 'run.json');
  try {
    writeRun({ key: '9', num: 9, events: [] }, root);
    const fillRun = JSON.parse(readFileSync(file, 'utf8')); // a fill starts
    const keepRun = JSON.parse(readFileSync(file, 'utf8')); // a phone keep, meanwhile
    keepAnswer(keepRun, 'Pronouns', 'she/her');
    writeRun(keepRun, root);
    fillRun.lastFill = { filled: [] };
    writeRun(fillRun, root); // the fill ends and saves its older copy
    const disk = JSON.parse(readFileSync(file, 'utf8'));
    assert.equal(disk.answers.pronouns.value, 'she/her');
    assert.ok(disk.lastFill, 'the fill\'s own data is saved too');
    assert.equal(fillRun.answers.pronouns.value, 'she/her', 'the in-memory run takes it too');
    // The newer entry wins either way round.
    fillRun.answers.pronouns = { ...fillRun.answers.pronouns, value: 'they/them', at: '2099-01-01T00:00:00.000Z' };
    writeRun(fillRun, root);
    const stale = JSON.parse(readFileSync(file, 'utf8'));
    stale.answers.pronouns = { ...stale.answers.pronouns, value: 'old', at: '2000-01-01T00:00:00.000Z' };
    writeRun(stale, root);
    assert.equal(JSON.parse(readFileSync(file, 'utf8')).answers.pronouns.value, 'they/them');
    assert.throws(() => writeRun({ key: '99', num: 99, events: [] }, root), /no job #99/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
