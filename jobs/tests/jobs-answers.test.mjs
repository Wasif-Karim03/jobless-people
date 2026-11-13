// The job's run file (lib/jobs/store.mjs, run.json in the job folder) and
// Your answers (lib/jobs/your-answers.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as S from '../lib/jobs/store.mjs';
import * as A from '../lib/jobs/your-answers.mjs';
import { makeRoot } from './fixtures/jobs-env.mjs';

const tmp = () => mkdtempSync(join(tmpdir(), 'jobs-answers-'));
const rmAll = (root) => rmSync(root, { recursive: true, force: true });

test('an ask has an id, waits as a step, and Remember is offered for their own sign-ins only', () => {
  const root = makeRoot();
  try {
    const ask = S.updateJob(7, (m) => S.setAsk(m, 7, 'allow', 'Sign in with Google on Workday', { site: 'Workday' }), root);
    assert.match(ask.id, /^ask-7-\d+$/);
    assert.equal(ask.remember, true);
    const fee = S.updateJob(7, (m) => S.setAsk(m, 7, 'allow', 'Pay the $50 application fee', { site: 'Workday' }), root);
    assert.equal(fee.remember, false);
    const ssn = S.updateJob(7, (m) => S.setAsk(m, 7, 'allow', 'Type your SSN', {}), root);
    assert.equal(ssn.remember, false);
    const job = S.readJob(7, root);
    assert.equal(job.morrow.ask.words, 'Type your SSN');
    assert.equal(job.morrow.steps.at(-1).state, 'waiting');
    S.updateJob(7, (m) => S.clearAsk(m), root);
    assert.equal(S.readJob(7, root).morrow.ask, undefined);
    assert.ok(S.readJob(7, root).morrow.steps.every(s => s.state === 'done'));
    assert.throws(() => S.updateJob(7, (m) => S.setAsk(m, 7, 'maybe', 'x'), root), /ask kind/);
  } finally { rmAll(root); }
});

test('steps: the one on now becomes done when the next arrives', () => {
  const m = {};
  S.addStep(m, { words: 'Opened the form', state: 'now' });
  S.addStep(m, { words: 'Filled page 1', command: 'form.mjs do 7', state: 'now' });
  assert.deepEqual(m.steps.map(s => s.state), ['done', 'now']);
  S.finishSteps(m);
  assert.deepEqual(m.steps.map(s => s.state), ['done', 'done']);
});

test('the run file is the job folder\'s: a number with no job is refused', () => {
  const root = makeRoot();
  try {
    S.updateJob(7, (m) => { m.v8 = true; }, root);
    assert.equal(S.readJob(7, root).morrow.v8, true);
    assert.ok(existsSync(join(root, 'data', 'jobs', '7', 'run.json')));
    assert.throws(() => S.updateJob(99, (m) => { m.v8 = true; }, root), /no job #99/);
    assert.equal(S.setStage, undefined);
  } finally { rmAll(root); }
});

test('notes are kept with the job and counted until done', () => {
  const m = {};
  S.addNotes(m, [{ label: 'Why us', text: ' warmer ', remember: true }, { text: '   ' }, { text: 'wrong resume' }]);
  assert.equal(S.openNotes(m).length, 2);
  assert.equal(m.notes[0].text, 'warmer');
  assert.equal(m.notes[0].label, 'Why us');
});

test('the send grant is a file that undo removes', () => {
  const root = makeRoot();
  try {
    S.writeGrant(9, 'a'.repeat(64), root);
    assert.equal(S.readGrant(9, root).sheet, 'a'.repeat(64));
    assert.equal(S.removeGrant(9, root), true);
    assert.equal(existsSync(S.grantFile(9, root)), false);
    assert.equal(S.grantFile(9, root), join(root, 'data', 'jobs', '9', 'grant.json'));
    assert.equal(S.removeGrant(9, root), false);
  } finally { rmAll(root); }
});

test('your answers: set, delete, restore, and the message groups them', () => {
  const root = tmp();
  try {
    const salary = A.setAnswer('Salary', '95,000 to 110,000 CAD', { root });
    A.setAnswer('Email', 'a@b.co', { root });
    const rule = A.addRule('Keep cover letters under 200 words', { root });
    let msg = A.answersMessage({ root, id: 'x1' });
    assert.equal(msg.id, 'x1');
    assert.deepEqual(msg.items.map(i => [i.name, i.group, i.rule]), [['Salary', 'work', false], ['Email', 'about', false], ['Keep cover letters under 200 words', 'rules', true]]);
    assert.deepEqual(A.changeAnswer(salary.id, 'set', '100,000 CAD', { root }), { ok: true });
    assert.equal(A.loadStore(root).items[0].value, '100,000 CAD');
    assert.equal(A.changeAnswer(salary.id, 'delete', null, { root }).ok, true);
    assert.equal(A.answersMessage({ root }).items.length, 2);
    // A repeated delete is the same answer, not an error.
    assert.equal(A.changeAnswer(salary.id, 'delete', null, { root }).ok, true);
    assert.equal(A.changeAnswer(salary.id, 'restore', null, { root }).ok, true);
    assert.equal(A.answersMessage({ root }).items.length, 3);
    assert.equal(A.changeAnswer('nope', 'set', 'x', { root }).ok, false);
    assert.equal(A.changeAnswer(rule.id, 'bogus', null, { root }).ok, false);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('Remember this: a typed value becomes the answer, a note becomes a rule, the newest rule is kept', () => {
  const root = tmp();
  try {
    A.remember({ label: 'Start date', text: 'two weeks', value: 'Two weeks after an offer' }, { root });
    A.remember({ label: 'Why us', text: 'warmer, and mention Toronto' }, { root });
    const store = A.loadStore(root);
    assert.equal(store.items.find(i => i.name === 'Start date').value, 'Two weeks after an offer');
    assert.equal(store.items.find(i => i.rule).name, 'Why us: warmer, and mention Toronto');
    assert.equal(A.newestRule(root).words, 'Why us: warmer, and mention Toronto');
    // A permission rule is a rule in Rules but is not the "Fix them" rule.
    A.addRule('Sign in with Google on Workday', { root, applies: false });
    assert.equal(A.newestRule(root).words, 'Why us: warmer, and mention Toronto');
    assert.equal(A.allowedByRule('sign in with google on workday', root), true);
    assert.equal(A.learnedFromStore(root).get('start date'), 'Two weeks after an offer');
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('Remember this twice on one question: the newer rule takes the older one\'s place, which can come back', () => {
  const root = tmp();
  try {
    const old = A.remember({ label: 'Claude Code', text: 'since launch' }, { root });
    A.remember({ label: 'Why us', text: 'warmer' }, { root });
    A.remember({ label: 'Claude Code', text: 'every project, every day' }, { root });
    const store = A.loadStore(root);
    assert.deepEqual(store.items.filter(i => i.rule).map(i => i.name), ['Why us: warmer', 'Claude Code: every project, every day']);
    assert.deepEqual(store.removed.map(r => r.id), [old.id]);
    assert.equal(A.changeAnswer(old.id, 'restore', null, { root }).ok, true);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('the weekly tidy merges and shows Tidied from for a week; Undo the tidy brings the olds back for good', () => {
  const root = tmp();
  const t0 = '2026-10-27T09:00:00.000Z';
  try {
    const a = A.setAnswer('Salary', '95k CAD', { root });
    const b = A.setAnswer('Expected salary', '95,000 CAD', { root });
    const c = A.setAnswer('Pay expectations', '95-110k CAD', { root });
    assert.equal(A.applyTidy([{ keep: a.id, from: [b.id, c.id], value: '95,000 to 110,000 CAD' }], { root, now: t0 }), 1);
    let msg = A.answersMessage({ root, now: new Date('2026-10-30T00:00:00Z') });
    assert.equal(msg.items.length, 1);
    assert.equal(msg.items[0].value, '95,000 to 110,000 CAD');
    assert.deepEqual(msg.items[0].tidied.from, ['Salary: 95k CAD', 'Expected salary: 95,000 CAD', 'Pay expectations: 95-110k CAD']);
    assert.ok(A.tidiedKeys(root, Date.parse('2026-10-30T00:00:00Z')).has('expected salary'));
    // After the week the mark is gone.
    assert.equal(A.answersMessage({ root, now: new Date('2026-11-05T00:00:00Z') }).items[0].tidied, undefined);
    assert.equal(A.tidiedKeys(root, Date.parse('2026-11-05T00:00:00Z')).size, 0);
    assert.equal(A.changeAnswer(a.id, 'untidy', null, { root }).ok, true);
    assert.equal(A.answersMessage({ root }).items.length, 3);
    // Never merged again.
    const x = A.loadStore(root).items;
    assert.equal(A.applyTidy([{ keep: x[0].id, from: [x[1].id], value: 'x' }], { root, now: '2026-11-10T00:00:00.000Z' }), 0);
    assert.equal(A.changeAnswer(a.id, 'untidy', null, { root }).ok, false);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('the tidy is due when it has not run for a week', () => {
  const root = tmp();
  try {
    assert.equal(A.tidyDue(root), false);
    A.setAnswer('Salary', '1', { root });
    A.setAnswer('Start date', '2', { root });
    assert.equal(A.tidyDue(root), true);
    A.applyTidy([], { root, now: new Date().toISOString() });
    assert.equal(A.tidyDue(root), false);
    assert.equal(A.tidyDue(root, Date.now() + 8 * 86400000), true);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('writers to Your answers at the same time lose nothing', async () => {
  const { spawn } = await import('node:child_process');
  const root = makeRoot();
  try {
    const mod = new URL('../lib/jobs/your-answers.mjs', import.meta.url).href;
    const writer = (w) => new Promise((done, fail) => {
      const code = `const A = await import(${JSON.stringify(mod)}); for (let i = 0; i < 15; i++) A.setAnswer('Question ${w} ' + i, 'yes', { root: ${JSON.stringify(root)} });`;
      const c = spawn(process.execPath, ['--input-type=module', '-e', code], { stdio: ['ignore', 'ignore', 'pipe'] });
      let err = '';
      c.stderr.on('data', d => { err += d; });
      c.on('close', n => (n === 0 ? done() : fail(new Error(err))));
    });
    await Promise.all(Array.from({ length: 12 }, (_, w) => writer(w)));
    assert.equal(A.loadStore(root).items.length, 12 * 15);
  } finally { rmAll(root); }
});
