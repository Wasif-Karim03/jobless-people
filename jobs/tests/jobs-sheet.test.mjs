// tests/jobs-v8-sheet.test.mjs — the v8 sheet and the acts that change a job (lib/jobs/sheet.mjs,
// lib/jobs/acts.mjs): unsure, written, tidied, fixed; steps, sent, people, finding;
// notes, Fixing your note, confirm, send, undo, the answers store. Offline.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { makeRoot, prepared, Q } from './fixtures/jobs-env.mjs';
import { beginAgent, recordPage, finishAgent } from '../lib/apply/record.mjs';
import { sheetsFor } from '../scripts/apply/jobs.mjs';
import { doAct, hashOf, fixIsTextOnly, OWNER_ACTS } from '../lib/jobs/acts.mjs';
import { updateJob, readJob, addStep, readGrant, grantFile, grantMac } from '../lib/jobs/store.mjs';
import { buildJobs } from '../lib/jobs/list.mjs';
import { applyTidy, setAnswer, loadStore, answersMessage } from '../lib/jobs/your-answers.mjs';
import { addContact } from '../lib/jobs/people.mjs';

// The companion's key (MORROW_ACT_KEY): send, confirm and allow need it.
const KEY = '0'.repeat(64);
const state = (root, n) => buildJobs({ root }).jobs.find(j => j.num === n);

test('questions carry unsure, written and tidied; steps and people ride along; no replies', () => {
  const root = makeRoot();
  try {
    prepared(root, 8, [Q.first, Q.salary, Q.why, Q.guess]);
    updateJob(8, (m) => { addStep(m, { words: 'Opened the form', command: 'form.mjs begin 8', at: '2026-10-26T10:00:00Z' }); }, root);
    const a = setAnswer('Salary expectations', '95k', { root });
    const b = setAnswer('Pay expectations', '95,000', { root });
    applyTidy([{ keep: a.id, from: [b.id], value: '95,000 CAD' }], { root, now: new Date().toISOString() });
    const [sheet] = sheetsFor([8], { root });
    const q = Object.fromEntries(sheet.questions.map(x => [x.label, x]));
    assert.equal(q['Years of dbt'].unsure, true);
    assert.equal(q['Why us'].written, true);
    assert.equal(q['Why us'].unsure, false);
    assert.equal(q['Salary expectations'].tidied, true);
    assert.equal(q['First name'].tidied, false);
    assert.deepEqual(sheet.steps, [{ words: 'Opened the form', command: 'form.mjs begin 8', at: '2026-10-26T10:00:00Z', state: 'done' }]);
    assert.equal(sheet.replies, undefined, 'after Applied is Duet\'s');
    assert.deepEqual(sheet.people, [], 'every job carries its people');
    assert.equal(sheet.sent, undefined);
    assert.match(sheet.hash, /^[0-9a-f]{64}$/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('written is what the agent wrote for the job (drafted), not a big box or a word in the label (#1729)', () => {
  const root = makeRoot();
  try {
    const job = { label: 'Experience 1', kind: 'textarea', required: false, value: 'Engineer, Initech, 06/2026 - Present', source: 'profile' };
    const why = { label: 'Why are you interested in this role?', kind: 'select', required: true, value: 'Career growth', source: 'profile', options: ['Career growth', 'Pay'] };
    prepared(root, 8, [Q.first, Q.why, job, why]);
    const q = Object.fromEntries(sheetsFor([8], { root })[0].questions.map(x => [x.label, x]));
    assert.deepEqual([q['Why us'].written, q['Experience 1'].written, q['Why are you interested in this role?'].written], [true, false, false]);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('an unsure mark counts only on the agent\'s own answers, not on the brief\'s', () => {
  const root = makeRoot();
  try {
    const heard = { label: 'How did you hear about us?', kind: 'select', required: true, value: 'Company website', source: 'profile', unsure: true };
    const azure = { label: 'Years with Azure AI', kind: 'select', required: true, value: '0-2 years', source: 'you', unsure: true };
    prepared(root, 8, [Q.first, heard, azure, Q.guess]);
    const [sheet] = sheetsFor([8], { root });
    const q = Object.fromEntries(sheet.questions.map(x => [x.label, x]));
    assert.equal(q['How did you hear about us?'].unsure, false, 'the brief answered it');
    assert.equal(q['Years with Azure AI'].unsure, true, 'the agent chose it');
    assert.equal(q['Years of dbt'].unsure, true, 'the agent drafted it');
    assert.equal(state(root, 8).unsure, 2);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('an optional question the agent left empty is on the sheet, unmarked, and outside the hash', () => {
  const root = makeRoot();
  try {
    const goals = { label: 'What are your career goals?', kind: 'textarea', required: false, value: null, source: 'you' };
    prepared(root, 8, [Q.first, goals]);
    const [sheet] = sheetsFor([8], { root });
    const q = Object.fromEntries(sheet.questions.map(x => [x.label, x]));
    assert.equal(q['What are your career goals?'].value, null);
    assert.equal(q['What are your career goals?'].unsure, false, 'optional: not theirs to check');
    assert.equal(state(root, 8).state, 'ready');
    assert.ok(!state(root, 8).unsure, 'nothing of theirs to check');
    const alone = (() => { const r2 = makeRoot(); try { prepared(r2, 8, [Q.first]); return sheetsFor([8], { root: r2 })[0].hash; } finally { rmSync(r2, { recursive: true, force: true }); } })();
    assert.equal(sheet.hash, alone, 'the empty optional row changes no answer');
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('a required answer left blank is unsure, as one with no answer is', () => {
  const root = makeRoot();
  try {
    const blank = { label: 'Desired salary', kind: 'text', required: true, value: '  ', source: 'drafted' };
    prepared(root, 8, [Q.first, blank]);
    const [sheet] = sheetsFor([8], { root });
    const q = Object.fromEntries(sheet.questions.map(x => [x.label, x]));
    assert.equal(q['Desired salary'].unsure, true);
    assert.equal(q['Desired salary'].written, false);
    assert.equal(q['First name'].unsure, false);
    assert.equal(state(root, 8).state, 'check');
    assert.equal(state(root, 8).unsure, 1);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('a sheet has its people (before Applied too), finding and, once applied, when it went', () => {
  const root = makeRoot();
  try {
    mkdirSync(join(root, 'config'), { recursive: true });
    writeFileSync(join(root, 'config', 'profile.yml'), 'candidate:\n  school_short: Elmridge\n');
    addContact(10, 'Kappa', { name: 'Ann Lee', title: 'Recruiter', kind: 'recruiter', degree: '2', owu: 'yes' }, { root, now: '2026-10-01T00:00:00Z' });
    assert.equal(addContact(10, 'Kappa', { name: 'Ann Lee' }, { root }), false, 'already listed for this job');
    assert.equal(doAct('find-people', { nums: [10] }, { root }).ok, true);
    const [sheet] = sheetsFor([10], { root });
    assert.equal(sheet.replies, undefined);
    assert.deepEqual(sheet.people.map(p => [p.name, p.kind, p.school, p.degree]), [['Ann Lee', 'recruiter', 'Elmridge', '2nd']]);
    assert.equal(sheet.finding, 'looking');
    assert.deepEqual(sheet.sent, { at: '2026-10-10' });
    // Find people ends: found one more, so it is not "none".
    doAct('found-person', { nums: [10], person: { name: 'Bo Chen', kind: 'hiring-manager', linkedin: 'https://www.linkedin.com/in/bochen' } }, { root });
    assert.equal(doAct('find-done', { nums: [10], before: 1 }, { root }).found, 1);
    assert.equal(sheetsFor([10], { root })[0].finding, undefined);
    doAct('find-done', { nums: [10], before: 2 }, { root });
    assert.equal(sheetsFor([10], { root })[0].finding, 'none');
    // Before Applied: the same people page, found for #7.
    doAct('found-person', { nums: [7], person: { name: 'Cy Park', kind: 'peer' } }, { root });
    assert.deepEqual(sheetsFor([7], { root })[0].people.map(p => p.name), ['Cy Park']);
    assert.equal(sheetsFor([7], { root })[0].sent, undefined);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('the retired acts are gone: no replies, drafts, stages or contacted', () => {
  const root = makeRoot();
  try {
    for (const kind of ['stage', 'contacted', 'write-begin', 'write-fail', 'draft', 'add-reply', 'mail-stage']) {
      const r = doAct(kind, { nums: [10] }, { root });
      assert.equal(r.ok, false, kind);
      assert.match(r.why, /isn't something the computer does/);
    }
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('Confirm needs the sheet they read; a typed Fixed answer is kept as it is; the job is then ready', () => {
  const root = makeRoot();
  try {
    prepared(root, 8, [Q.first, Q.guess]);
    assert.equal(state(root, 8).state, 'check');
    const hash = hashOf(8, root);
    assert.equal(doAct('confirm', { nums: [8], sheet: 'f'.repeat(64) }, { root, key: KEY }).ok, false);
    assert.match(doAct('confirm', { nums: [8], sheet: 'f'.repeat(64) }, { root, key: KEY }).why, /changed/);
    const r = doAct('confirm', { nums: [8], sheet: hash, typed: [{ label: 'Years of dbt', value: '3', remember: true }] }, { root, key: KEY });
    assert.equal(r.ok, true);
    assert.equal(state(root, 8).state, 'ready');
    assert.equal(readJob(8, root).answers['years of dbt'].value, '3');
    assert.equal(readJob(8, root).answers['years of dbt'].source, 'you');
    assert.equal(loadStore(root).items.find(i => i.name === 'Years of dbt').value, '3');
    assert.equal(sheetsFor([8], { root })[0].questions.every(q => q.unsure === false), true);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('Send: a grant for that hash only, refused for any other; Undo removes it, until it has gone', () => {
  const root = makeRoot();
  try {
    prepared(root, 7, [Q.first, Q.salary]);
    const hash = hashOf(7, root);
    assert.equal(doAct('send', { nums: [7], sheet: '0'.repeat(64) }, { root, key: KEY }).ok, false);
    assert.equal(existsSync(grantFile(7, root)), false);
    assert.equal(doAct('send', { nums: [7], sheet: hash }, { root, key: KEY }).ok, true);
    assert.equal(readGrant(7, root).sheet, hash);
    assert.equal(readGrant(7, root).answers.length, 2);
    assert.equal(doAct('undo', { nums: [7] }, { root }).ok, true);
    assert.equal(existsSync(grantFile(7, root)), false);
    assert.equal(state(root, 7).state, 'ready');
    // Too late: the click was made.
    doAct('send', { nums: [7], sheet: hash }, { root, key: KEY });
    updateJob(7, (m, run) => { run.pendingSubmit = { at: '2026-10-27T12:00:00Z', state: 'unknown' }; }, root);
    const late = doAct('undo', { nums: [7] }, { root });
    assert.deepEqual([late.ok, late.why, late.at], [false, 'sent', '2026-10-27T12:00:00Z']);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('Apply right after Confirm goes with the sheet they read before their typed answers, until it changes again', () => {
  const root = makeRoot();
  try {
    prepared(root, 8, [Q.first, Q.guess]);
    const read = hashOf(8, root);
    doAct('confirm', { nums: [8], sheet: read, typed: [{ label: 'Years of dbt', value: '3', remember: false }] }, { root, key: KEY });
    const confirmed = hashOf(8, root);
    assert.notEqual(confirmed, read);
    // Their phone hasn't the new sheet yet: the one they read goes.
    assert.equal(doAct('send', { nums: [8], sheet: read }, { root, key: KEY }).ok, true);
    assert.equal(readGrant(8, root).sheet, confirmed);
    doAct('undo', { nums: [8] }, { root });
    // Changed since the Confirm: the sheet before it no longer goes.
    doAct('confirm', { nums: [8], sheet: confirmed, typed: [{ label: 'Years of dbt', value: '4', remember: false }] }, { root, key: KEY });
    const again = doAct('send', { nums: [8], sheet: read }, { root, key: KEY });
    assert.deepEqual([again.ok, existsSync(grantFile(8, root))], [false, false]);
    assert.match(again.why, /changed/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('I sent it: a send that was not confirmed becomes theirs, the grant goes; refused with none waiting', () => {
  const root = makeRoot();
  try {
    prepared(root, 7, [Q.first, Q.salary]);
    assert.equal(doAct('sent-by-hand', { nums: [7] }, { root }).ok, false);
    doAct('send', { nums: [7], sheet: hashOf(7, root) }, { root, key: KEY });
    updateJob(7, (m, run) => { run.pendingSubmit = { at: '2026-10-27T12:00:00Z', state: 'unknown' }; }, root);
    const stuck = state(root, 7);
    assert.deepEqual([stuck.state, stuck.ask.unconfirmed], ['stuck', true]);
    assert.equal(doAct('sent-by-hand', { nums: [7] }, { root, now: '2026-10-27T12:05:00Z' }).ok, true);
    const run = readJob(7, root);
    assert.deepEqual([run.pendingSubmit, run.submitted.at, run.morrow.ask], [undefined, '2026-10-27T12:05:00Z', undefined]);
    assert.equal(existsSync(grantFile(7, root)), false);
    assert.equal(run.morrow.steps.at(-1).words, 'You sent it yourself');
    assert.equal(doAct('sent-by-hand', { nums: [7] }, { root }).ok, false);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('looks sent after a Prepare: a send not confirmed, in the companion\'s words, over a stuck ask; I sent it or Retry settles it', () => {
  const root = makeRoot();
  try {
    prepared(root, 7, [Q.first, Q.salary]);
    const why = 'This may have gone to Acme during Prepare: the page said "Thank you for applying."';
    assert.equal(doAct('looks-sent', { nums: [7], words: ' ' }, { root }).ok, false);
    doAct('agent-ask', { nums: [7], kind: 'stuck', words: 'The run ended without finishing the job.' }, { root });
    assert.equal(doAct('looks-sent', { nums: [7], words: why }, { root, now: '2026-11-05T12:00:00Z' }).ok, true);
    const shown = state(root, 7);
    assert.deepEqual([shown.state, shown.ask.unconfirmed, shown.ask.words], ['stuck', true, why]);
    assert.equal(doAct('looks-sent', { nums: [7], words: why }, { root }).ok, false, 'one waiting already');
    doAct('retry', { nums: [7] }, { root });
    assert.equal(readJob(7, root).pendingSubmit, undefined);
    assert.notEqual(state(root, 7).state, 'stuck');
    doAct('looks-sent', { nums: [7], words: why }, { root });
    assert.equal(doAct('sent-by-hand', { nums: [7] }, { root }).ok, true);
    assert.equal(doAct('looks-sent', { nums: [7], words: why }, { root }).ok, false, 'sent');
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('Send back: notes kept on the job, Remember notes become rules, text-only when every note is on an answer', () => {
  const root = makeRoot();
  try {
    prepared(root, 7, [Q.first, Q.salary, Q.why]);
    const r = doAct('send-back', { nums: [7], notes: [{ label: 'Why us', text: 'warmer, and mention Toronto', remember: true }, { label: 'Salary expectations', text: 'say 100k', remember: false }] }, { root, now: '2026-10-27T10:00:00Z' });
    assert.deepEqual([r.ok, r.textOnly], [true, true]);
    const m = readJob(7, root).morrow;
    assert.equal(m.notes.length, 2);
    // The Fix agent reads them in the sheet, until a fix has dealt with them.
    const notes = () => sheetsFor([7], { root })[0].notes;
    assert.deepEqual(notes().map(n => [n.label, n.text, n.remember]), [['Why us', 'warmer, and mention Toronto', true], ['Salary expectations', 'say 100k', false]]);
    doAct('fixed', { nums: [7] }, { root });
    assert.equal(notes(), undefined);
    assert.equal(m.fixing.textOnly, true);
    assert.equal(fixIsTextOnly(7, root), true);
    assert.equal(loadStore(root).items.filter(i => i.rule).length, 1);
    assert.equal(loadStore(root).rule.words, 'Why us: warmer, and mention Toronto');
    // A note on the whole application is browser work.
    const r2 = doAct('send-back', { nums: [7], notes: [{ text: 'wrong resume', remember: false }] }, { root });
    assert.equal(r2.textOnly, false);
    assert.equal(doAct('send-back', { nums: [7], notes: [{ text: 'x'.repeat(4001) }] }, { root }).ok, false);
    const said = () => readJob(7, root).morrow.steps.at(-1).words;
    assert.equal(said(), 'You sent it back with a note');
    // Fix them sends it back by their rule: its step says so.
    doAct('send-back', { nums: [7], notes: [{ text: 'Keep it short', remember: false }], rule: true }, { root });
    assert.equal(said(), 'You asked it to follow your new rule');
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('Fixing your note ends as To check marked Fixed: what changed shows Was and the note; Confirm clears it', async () => {
  const root = makeRoot();
  try {
    prepared(root, 7, [Q.first, Q.salary, Q.why]);
    doAct('send-back', { nums: [7], notes: [{ label: 'Why us', text: 'warmer', remember: false }] }, { root });
    await new Promise(r => setTimeout(r, 15)); // the fix comes after the fill, as in life
    doAct('fix', { nums: [7], label: 'Why us', value: 'Because the Toronto team makes work that matters.' }, { root });
    doAct('fixed', { nums: [7] }, { root });
    const job = state(root, 7);
    assert.deepEqual([job.state, job.fixed], ['check', true]);
    const q = sheetsFor([7], { root })[0].questions.find(x => x.label === 'Why us');
    assert.equal(q.value, 'Because the Toronto team makes work that matters.');
    assert.deepEqual(q.fixed, { was: 'Because the work matters.', note: 'warmer' });
    assert.equal(sheetsFor([7], { root })[0].questions.filter(x => x.fixed).length, 1);
    const hash = hashOf(7, root);
    doAct('confirm', { nums: [7], sheet: hash }, { root, key: KEY });
    assert.equal(state(root, 7).state, 'ready');
    assert.equal(sheetsFor([7], { root })[0].questions.find(x => x.label === 'Why us').fixed, undefined);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('Fixed is what the Fix agent said it changed: an answer recorded again in other words is not Fixed (#1729)', async () => {
  const root = makeRoot();
  try {
    const job = { label: 'Experience 1', kind: 'textarea', required: false, value: 'Engineer, Initech, 06/2026 - Present (current job); from cv.md', source: 'profile' };
    prepared(root, 7, [Q.first, Q.salary, job]);
    doAct('send-back', { nums: [7], notes: [{ text: 'I changed the salary', remember: false }] }, { root });
    await new Promise(r => setTimeout(r, 15));
    doAct('fix', { nums: [7], label: 'Salary expectations', value: '100,000 CAD' }, { root });
    await new Promise(r => setTimeout(r, 15));
    // The Fix agent records the form again; its words for the job differ, the page doesn't.
    updateJob(7, (m, run) => {
      beginAgent(run);
      recordPage(run, 'https://boards.greenhouse.io/x/jobs/1', [Q.first, { ...Q.salary, value: '100,000 CAD', source: 'drafted' }, { ...job, value: 'Engineer, Initech, 06/2026 - Present' }]);
      finishAgent(run, 'https://boards.greenhouse.io/x/jobs/1');
    }, root);
    doAct('fixed', { nums: [7] }, { root });
    const q = Object.fromEntries(sheetsFor([7], { root })[0].questions.map(x => [x.label, x]));
    assert.deepEqual(q['Salary expectations'].fixed, { was: '95,000 CAD', note: 'I changed the salary' });
    assert.equal(q['Experience 1'].value, 'Engineer, Initech, 06/2026 - Present');
    assert.equal(q['Experience 1'].fixed, undefined);
    assert.equal(readJob(7, root).morrow.changes, undefined);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('A note that agrees with an unsure answer clears it: the answer is kept and no longer unsure', async () => {
  const root = makeRoot();
  try {
    prepared(root, 7, [Q.first, Q.guess]);
    assert.equal(sheetsFor([7], { root })[0].questions.find(x => x.label === 'Years of dbt').unsure, true);
    doAct('send-back', { nums: [7], notes: [{ label: 'Years of dbt', text: 'two is right', remember: false }] }, { root });
    await new Promise(r => setTimeout(r, 15));
    doAct('fix', { nums: [7], label: 'Years of dbt', value: '2' }, { root });
    doAct('fixed', { nums: [7] }, { root });
    const q = sheetsFor([7], { root })[0].questions.find(x => x.label === 'Years of dbt');
    assert.deepEqual([q.value, q.unsure, q.fixed], ['2', false, undefined]);
    assert.equal(state(root, 7).unsure, 0);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('An option they tapped goes as typed with Send back: kept as theirs and no longer unsure once the note is fixed', async () => {
  const root = makeRoot();
  try {
    prepared(root, 7, [Q.first, Q.guess, Q.why]);
    await new Promise(r => setTimeout(r, 15)); // they tap after the fill
    doAct('send-back', { nums: [7], notes: [{ label: 'Why us', text: 'warmer', remember: false }], typed: [{ label: 'Years of dbt', value: '3', remember: false }] }, { root });
    await new Promise(r => setTimeout(r, 15));
    doAct('fix', { nums: [7], label: 'Why us', value: 'Because the Toronto team makes work that matters.' }, { root });
    doAct('fixed', { nums: [7] }, { root });
    const q = sheetsFor([7], { root })[0].questions.find(x => x.label === 'Years of dbt');
    assert.deepEqual([q.value, q.source, q.unsure], ['3', 'you', false]);
    assert.equal(state(root, 7).unsure, 0);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('the grant\'s mac: HMAC-SHA256 of "send <num> <sheet>" under the key (the companion\'s test vector)', () => {
  assert.equal(grantMac('0'.repeat(64), 7, 'abc'), '9d436eb3f79ceb242a470c2c0dd52c2da6aafe10dd749c81b070dfe4603c1c4a');
});

test('owner acts need the companion\'s key: without it send, confirm and allow refuse and no grant is written', () => {
  const root = makeRoot();
  try {
    assert.deepEqual([...OWNER_ACTS].sort(), ['allow', 'confirm', 'send']);
    prepared(root, 7, [Q.first, Q.salary]);
    const hash = hashOf(7, root);
    assert.deepEqual(doAct('send', { nums: [7], sheet: hash }, { root, key: '' }), { ok: false, why: 'Only the phone does that.' });
    assert.equal(existsSync(grantFile(7, root)), false);
    assert.deepEqual(doAct('confirm', { nums: [7], sheet: hash }, { root, key: '' }), { ok: false, why: 'Only the phone does that.' });
    updateJob(5, (m) => { m.ask = { id: 'ask-5-1', kind: 'allow', words: 'Sign in', remember: false }; }, root);
    assert.deepEqual(doAct('allow', { nums: [5], ask: 'ask-5-1' }, { root, key: '' }), { ok: false, why: 'Only the phone does that.' });
    assert.equal(readJob(5, root).morrow.ask.id, 'ask-5-1', 'the ask stays');
    assert.equal(doAct('send', { nums: [7], sheet: hash }, { root, key: KEY }).ok, true);
    const grant = readGrant(7, root);
    assert.equal(grant.mac, grantMac(KEY, 7, grant.sheet));
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('the other acts need no key: fixed, found-person, find-done and drop', () => {
  const root = makeRoot();
  try {
    prepared(root, 7, [Q.first]);
    assert.equal(doAct('fixed', { nums: [7] }, { root, key: '' }).ok, true);
    assert.equal(doAct('found-person', { nums: [10], person: { name: 'Bo Chen', kind: 'peer' } }, { root, key: '' }).ok, true);
    assert.equal(doAct('find-done', { nums: [10], before: 0 }, { root, key: '' }).ok, true);
    assert.equal(doAct('drop', { nums: [7] }, { root, key: '' }).ok, true);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('Allow: the ask goes, a rule is made only for their own sign-in with Remember this; Deny keeps what they said instead', () => {
  const root = makeRoot();
  try {
    updateJob(5, (m) => { m.ask = { id: 'ask-5-1', kind: 'allow', words: 'Sign in with Google on Workday', remember: true }; }, root);
    assert.equal(doAct('allow', { nums: [5], ask: 'ask-5-1', remember: true }, { root, key: KEY }).ok, true);
    assert.equal(readJob(5, root).morrow.ask, undefined);
    assert.equal(loadStore(root).items.find(i => i.rule).name, 'Sign in with Google on Workday');
    assert.equal(loadStore(root).rule, undefined, 'a permission is not the "Fix them" rule');
    updateJob(6, (m) => { m.ask = { id: 'ask-6-1', kind: 'allow', words: 'Pay the $50 fee', remember: false }; }, root);
    doAct('allow', { nums: [6], ask: 'ask-6-1', remember: true }, { root, key: KEY });
    assert.equal(loadStore(root).items.filter(i => i.rule).length, 1, 'a fee is asked every time');
    updateJob(6, (m) => { m.ask = { id: 'ask-6-2', kind: 'allow', words: 'Email the recruiter', remember: false }; }, root);
    doAct('deny', { nums: [6], ask: 'ask-6-2', instead: 'skip it' }, { root });
    assert.deepEqual(readJob(6, root).morrow.denied.map(d => d.instead), ['skip it']);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('the answer act changes Your answers and prints the message', () => {
  const root = makeRoot();
  try {
    const a = setAnswer('Salary', '95k', { root });
    assert.equal(doAct('answer', { answer: a.id, op: 'set', value: '100k' }, { root }).ok, true);
    assert.equal(answersMessage({ root }).items[0].value, '100k');
    assert.equal(doAct('answer', { answer: a.id, op: 'set', value: 'x'.repeat(4001) }, { root }).ok, false);
    assert.equal(doAct('nonsense', {}, { root }).ok, false);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('Drop stops work and keeps it; Retry clears the ask', () => {
  const root = makeRoot();
  try {
    prepared(root, 7, [Q.first]);
    doAct('send', { nums: [7], sheet: hashOf(7, root) }, { root, key: KEY });
    doAct('drop', { nums: [7] }, { root });
    assert.equal(existsSync(grantFile(7, root)), false);
    assert.equal(state(root, 7).state, 'dropped');
    assert.ok(readJob(7, root).lastFill, 'what was done is kept');
    updateJob(5, (m) => { m.ask = { id: 'a', kind: 'stuck', words: 'x', remember: false }; m.refused = { grant: 'g', n: 2 }; }, root);
    doAct('retry', { nums: [5] }, { root });
    assert.equal(readJob(5, root).morrow.ask, undefined);
    // Their Try again counts the refused submits again from none (#1442: one more refusal made it Stuck again).
    assert.equal(readJob(5, root).morrow.refused, undefined);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('An answer sent as the form held it (submit --as-page) shows on the Applied sheet: what went, what they sent, why', () => {
  const root = makeRoot();
  try {
    prepared(root, 7, [Q.first, Q.salary]);
    const accepted = { sent: Q.salary.value, holds: '95000', why: 'the form takes a number', at: '2026-10-28T12:00:00Z' };
    updateJob(7, (m) => { m.accepted = { [Q.salary.label]: accepted }; }, root);
    const salary = () => sheetsFor([7], { root })[0].questions.find(x => x.label === Q.salary.label);
    // Not sent yet: the sheet is their answer, unmarked.
    assert.deepEqual([salary().value, salary().went], [Q.salary.value, undefined]);
    updateJob(7, (m, run) => { run.submitted = { at: '2026-10-28T12:01:00Z' }; }, root);
    assert.deepEqual([salary().value, salary().went], ['95000', { sent: Q.salary.value, why: 'the form takes a number' }]);
    // An accept of another answer than the one on the sheet says nothing of it.
    updateJob(7, (m) => { m.accepted[Q.salary.label].sent = '80,000 CAD'; }, root);
    assert.deepEqual([salary().value, salary().went], [Q.salary.value, undefined]);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
