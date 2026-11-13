// tests/apply-sheet.test.mjs — the sheet as data (lib/apply/sheet.mjs): stage, blocker, sources, hash.
import { pass, fail } from './helpers.mjs';
import assert from 'node:assert';
import { stageOf, blockerOf, preparedAt, byAgent, sheetOf, sheetHash } from '../lib/apply/sheet.mjs';
import { keepAnswer, flagAnswer } from '../lib/apply/kept.mjs';

const ok = (name, fn) => { try { fn(); pass(name); } catch (e) { fail(`${name} — ${e.message}`); } };

const AT = '2026-10-20T09:00:00.000Z';
const ent = (label, extra = {}) => ({ id: 'f' + label, label, kind: 'text', required: true, key: 'first_name', ...extra });
const fillEvent = { at: AT, type: 'fill', filled: 1, asked: 0, failed: 0 };
const report = (o = {}) => ({ filled: [], asked: [], optional: [], skipped: [], consentPending: [], failed: [], kept: [], ...o });
const runOf = (lastFill, events = [fillEvent], more = {}) => ({ key: '1', num: 1, events, ...(lastFill ? { lastFill } : {}), ...more });

console.log('\napply sheet — lib/apply/sheet.mjs');

ok('stageOf: new, answers, ready', () => {
  assert.equal(stageOf({ events: [] }), 'new');
  assert.equal(stageOf(runOf(report({ asked: [ent('Pronouns', { key: null })] }))), 'answers');
  assert.equal(stageOf(runOf(report({ filled: [ent('First name', { value: 'Ada' })] }))), 'ready');
  assert.equal(stageOf(runOf(report({ asked: [ent('Nickname', { required: false })] }))), 'ready', 'an optional question is not open');
});

ok('stageOf: computer for an account wall, a consent gate, no form and a wall', () => {
  for (const type of ['account-wall', 'consent-gate', 'no-form']) assert.equal(stageOf(runOf(null, [{ at: AT, type }])), 'computer', type);
  assert.equal(stageOf(runOf(report({ wall: 'email code: the user types the code' }))), 'computer');
  assert.equal(stageOf(runOf(report(), [fillEvent, { at: AT, type: 'no-form' }])), 'computer', 'the last event wins over an older fill');
  assert.equal(stageOf(runOf(report({ filled: [ent('First name', { value: 'Ada' })] }), [{ at: AT, type: 'no-form' }, fillEvent])), 'ready', 'a later fill clears it');
});

ok('stageOf: a fill that found no field at all is not ready (the sign-in chooser read as an empty form)', () => {
  const run = runOf(report());
  assert.equal(stageOf(run), 'computer');
  assert.equal(blockerOf(run), 'no-form');
  const earlier = runOf(report(), [fillEvent], { earlierFilled: [ent('First name', { value: 'Ada' })] });
  assert.equal(stageOf(earlier), 'ready', 'earlier pages were typed: the last page just had nothing to ask');
});

ok('stageOf: a fill that typed only one email box is not ready (#1174 job alerts, #977 an email step)', () => {
  const email = ent('Please enter your email address', { kind: 'email', key: 'email', value: 'ada@example.com' });
  const run = runOf(report({ filled: [email] }));
  assert.equal(stageOf(run), 'computer');
  assert.equal(blockerOf(run), 'no-form');
  const page = runOf(report({ filled: [email], optional: [ent('Save Job', { kind: 'checkbox', required: false }), ent('Chatbot User Input Box With Send Button', { required: false })] }));
  assert.equal(stageOf(page), 'computer', 'the job page\'s save box and chat input are not a form');
  const login = runOf(report({ optional: [ent('Acme ID', { required: false }), ent('Remember me', { kind: 'checkbox', required: false })] }));
  assert.equal(stageOf(login), 'computer', 'a login page with only optional boxes');
  assert.equal(stageOf(runOf(report({ skipped: [ent('Job description', { kind: 'file', required: false })] }))), 'computer', 'only a skipped box');
  const alerts = runOf(report({ optional: [ent('Search by Keyword', { required: false })], kept: [ent('Select how often (in days) to receive an alert', { kind: 'number', value: '7' })] }));
  assert.equal(stageOf(alerts), 'computer', 'a job-alert box is not an application');
  assert.equal(stageOf(runOf(report({ filled: [ent('First name', { value: 'Ada' })] }), [fillEvent], { earlierFilled: [email] })), 'ready', 'past the email step');
});

ok('stageOf: a required field the fill could not set is never ready (radio and phone code failed)', () => {
  const failed = ent('Have you previously worked for this organization?', { kind: 'radio', key: 'previously_employed', error: 'elementHandle.click: Timeout 8000ms exceeded.' });
  const run = runOf(report({ filled: [ent('First name', { value: 'Ada' })], failed: [failed] }));
  assert.equal(stageOf(run), 'computer');
  assert.equal(blockerOf(run), 'field');
  const optional = runOf(report({ filled: [ent('First name', { value: 'Ada' })], failed: [{ ...failed, required: false }] }));
  assert.equal(stageOf(optional), 'ready', 'an optional field that failed does not hold the job');
  assert.equal(blockerOf(optional), null);
});

ok('stageOf: closed, sent, unsure', () => {
  assert.equal(stageOf(runOf(null, [{ at: AT, type: 'closed' }])), 'closed');
  assert.equal(stageOf(runOf(report(), [fillEvent], { submitted: { at: AT, state: 'submitted' } })), 'sent');
  assert.equal(stageOf(runOf(report(), [fillEvent], { pendingSubmit: { at: AT, state: 'unknown' } })), 'unsure');
});

ok('blockerOf reads the event or wall actually hit', () => {
  assert.equal(blockerOf(runOf(report({ filled: [ent('First name', { value: 'Ada' })] }))), null);
  assert.equal(blockerOf(runOf(null, [{ at: AT, type: 'account-wall' }])), 'account');
  assert.equal(blockerOf(runOf(null, [{ at: AT, type: 'consent-gate' }])), 'terms');
  assert.equal(blockerOf(runOf(null, [{ at: AT, type: 'no-form' }])), 'no-form');
  assert.equal(blockerOf(runOf(report({ wall: 'email code: the user types the code from the inbox' }))), 'code');
  assert.equal(blockerOf(runOf(report({ wall: 'recaptcha "I\'m not a robot" box: the user ticks it' }))), 'captcha');
  assert.equal(blockerOf(runOf(report({ wall: 'bot-check puzzle: the user solves it' }))), 'captcha');
  assert.equal(blockerOf(runOf(report({ wall: 'required terms box blocks Next ("I agree")' }))), 'terms');
  assert.equal(blockerOf(runOf(report({ wall: 'account: the user runs scripts/apply/account.mjs --all' }))), 'account');
  assert.equal(blockerOf(runOf(report({ wall: 'Next is disabled: a field on this page is still wrong' }))), 'wall');
  assert.equal(blockerOf(runOf(report(), [fillEvent], { pendingSubmit: { at: AT, state: 'unknown' } })), 'unsure');
});

ok('preparedAt is the last fill event', () => {
  assert.equal(preparedAt({ events: [] }), null);
  assert.equal(preparedAt({ events: [{ type: 'fill', at: 'a' }, { type: 'review', at: 'b' }, { type: 'fill', at: 'c' }] }), 'c');
});

ok('byAgent: the last state event came from the agent', () => {
  assert.equal(byAgent({ events: [] }), false);
  assert.equal(byAgent({ events: [{ type: 'fill', agent: true }, { type: 'account', state: 'ok' }] }), true, 'an account event is not a state');
  assert.equal(byAgent({ events: [{ type: 'fill', agent: true }, { type: 'no-form' }] }), false, 'the old script came after');
  assert.equal(byAgent({ events: [{ type: 'fill' }, { type: 'account-wall', agent: true }] }), true);
});

ok('sheetOf maps each question to its source', () => {
  const run = runOf(report({
    filled: [ent('First name', { value: 'Ada' }), ent('Why us?', { key: 'override', kind: 'textarea', value: 'Because.' }),
      ent('City', { key: 'learned', value: 'Atlanta' }), ent('Pronouns', { key: 'override', value: 'she/her' })],
    kept: [ent('Email', { key: 'email', value: 'ada@example.com' })],
    consentPending: [ent('I agree to the terms', { key: 'consent', kind: 'checkbox', value: 'Yes' })],
    asked: [ent('Salary?', { key: null, options: ['A', 'B'] })],
  }));
  keepAnswer(run, 'Why us?', 'Because.', { source: 'drafted' });
  keepAnswer(run, 'Pronouns', 'she/her');
  const s = sheetOf(run, { num: 1, resume: 'output/r.pdf' });
  const by = Object.fromEntries(s.questions.map(q => [q.label, q]));
  assert.equal(by['First name'].source, 'profile');
  assert.equal(by['Why us?'].source, 'drafted');
  assert.equal(by['Why us?'].confirmed, false);
  assert.equal(by.Pronouns.source, 'you');
  assert.equal(by.Pronouns.confirmed, true);
  assert.equal(by.City.source, 'learned');
  assert.equal(by.Email.source, 'form');
  assert.equal(by['I agree to the terms'].source, 'consent');
  assert.equal(by['I agree to the terms'].value, null, 'ticked when you apply');
  assert.equal(by['Salary?'].value, null);
  assert.deepEqual(by['Salary?'].options, ['A', 'B']);
  assert.equal(s.stage, 'answers');
  assert.equal(s.at, AT);
  assert.equal(s.resume, 'output/r.pdf');
  assert.equal(s.sent, null);
  assert.equal(s.num, 1);
});

ok('a kept answer closes an asked question', () => {
  const run = runOf(report({ asked: [ent('Pronouns *', { key: null })] }));
  assert.equal(stageOf(run), 'answers');
  keepAnswer(run, 'pronouns:', 'she/her');
  assert.equal(stageOf(run), 'review', 'closed, but not typed yet');
  const q = sheetOf(run, {}).questions[0];
  assert.equal(q.source, 'you');
  assert.equal(q.value, 'she/her');
  assert.equal(q.confirmed, true);
});

ok('a kept answer the form would not take keeps the question open', () => {
  const run = runOf(report({ asked: [ent('Six months?', { key: 'override', kind: 'combobox', options: ['Yes', 'No'], reason: 'no matching option', tried: 'Sure thing' })] }));
  keepAnswer(run, 'Six months?', 'Sure thing', { source: 'drafted' });
  assert.equal(stageOf(run), 'answers');
  const q = sheetOf(run, {}).questions[0];
  assert.equal(q.value, null);
  assert.equal(q.source, null);
  assert.deepEqual(q.options, ['Yes', 'No']);
  keepAnswer(run, 'Six months?', 'Yes');
  assert.equal(stageOf(run), 'review', 'a new answer counts until a fill tries it');
});

ok('sheetOf carries what was sent', () => {
  const run = runOf(report(), [fillEvent], { submitted: { at: AT, state: 'submitted', evidence: 'Thank you for applying' } });
  assert.deepEqual(sheetOf(run, {}).sent, { at: AT, evidence: 'Thank you for applying' });
  assert.equal(sheetOf(run, {}).stage, 'sent');
});

ok('earlier pages count, and a later page replaces its entries', () => {
  const run = runOf(report({ filled: [ent('Last name', { value: 'Lovelace' })] }), [fillEvent], { earlierFilled: [ent('First name', { value: 'Ada' }), ent('Last name', { value: 'old' })] });
  const q = sheetOf(run, {}).questions;
  assert.deepEqual(q.map(x => [x.label, x.value]), [['First name', 'Ada'], ['Last name', 'Lovelace']]);
});

const Q = (label, value, source = 'profile') => ({ label, value, source });

ok('the hash ignores order and changes with any value', () => {
  const a = sheetHash([Q('A', '1'), Q('B', '2')], 'r.pdf');
  assert.match(a, /^[0-9a-f]{64}$/);
  assert.equal(sheetHash([Q('B', '2'), Q('A', '1')], 'r.pdf'), a);
  assert.notEqual(sheetHash([Q('A', '1'), Q('B', '3')], 'r.pdf'), a);
  assert.notEqual(sheetHash([Q('A', '1'), Q('B', '2')], 'other.pdf'), a);
  assert.notEqual(sheetHash([Q('A', '1')], 'r.pdf'), a);
  assert.equal(sheetHash([Q('A', '1', 'you'), Q('B', '2', 'form')], 'r.pdf'), a, 'the source is not part of the hash');
});

const later = '2999-01-01T00:00:00.000Z';
const lateFill = { at: later, type: 'fill', filled: 1, asked: 0, failed: 0 };

ok('typed: false for a kept answer newer than the last fill, true after a later fill', () => {
  const run = runOf(report({ filled: [ent('First name', { value: 'Ada' })], asked: [ent('Pronouns', { key: null })] }));
  keepAnswer(run, 'Pronouns', 'she/her');
  let by = Object.fromEntries(sheetOf(run, {}).questions.map(q => [q.label, q]));
  assert.equal(by.Pronouns.typed, false);
  assert.equal(by['First name'].typed, true);
  assert.equal(stageOf(run), 'review');
  run.events.push(lateFill);
  by = Object.fromEntries(sheetOf(run, {}).questions.map(q => [q.label, q]));
  assert.equal(by.Pronouns.typed, true);
  assert.equal(stageOf(run), 'ready');
});

ok('a re-kept override question shows the kept value, untyped', () => {
  const run = runOf(report({ filled: [ent('Why us?', { key: 'override', kind: 'textarea', value: 'Old text.' })] }));
  run.answers = { 'why us': { label: 'Why us?', value: 'Old text.', source: 'you', confirmed: true, at: AT } };
  assert.equal(sheetOf(run, {}).questions[0].typed, true);
  keepAnswer(run, 'Why us?', 'New text.', { source: 'drafted' });
  const q = sheetOf(run, {}).questions[0];
  assert.equal(q.value, 'New text.');
  assert.equal(q.source, 'drafted');
  assert.equal(q.typed, false);
});

ok('a rewritten answer carries yours, source rewritten, unconfirmed', () => {
  const run = runOf(report({ asked: [ent('Why us?', { key: null, kind: 'textarea' })] }));
  keepAnswer(run, 'Why us?', 'my words');
  keepAnswer(run, 'Why us?', 'better words', { source: 'rewritten' });
  const q = sheetOf(run, {}).questions[0];
  assert.equal(q.value, 'better words');
  assert.equal(q.source, 'rewritten');
  assert.equal(q.confirmed, false);
  assert.equal(q.yours, 'my words');
  assert.equal(q.typed, false);
  run.events.push(lateFill);
  const t = sheetOf(run, {}).questions[0];
  assert.equal(t.typed, true);
  assert.equal(t.yours, 'my words', 'still their words after the form is typed');
});

ok('stageOf: answers beats review; the hash ignores typed and yours', () => {
  const run = runOf(report({ asked: [ent('Pronouns', { key: null }), ent('Why us?', { key: null, kind: 'textarea' })] }));
  keepAnswer(run, 'Why us?', 'mine');
  assert.equal(stageOf(run), 'answers');
  keepAnswer(run, 'Pronouns', 'she/her');
  assert.equal(stageOf(run), 'review');
  const a = sheetOf(run, {});
  const b = sheetHash(a.questions.map(({ typed, yours, ...q }) => q), null);
  assert.equal(a.hash, b);
});

const F = { what: 'it refuses to answer', why: 'Recruiters usually stop reading here.', suggestion: 'A full answer.' };
const flaggedRun = () => {
  const run = runOf(report({ filled: [ent('Why us?', { key: 'override', kind: 'textarea', value: 'No.' })] }));
  run.answers = { 'why us': { label: 'Why us?', value: 'No.', source: 'you', confirmed: true, at: AT } };
  flagAnswer(run, 'Why us?', F);
  return run;
};

ok('a flag rides on the question showing the kept answer; the stage is flagged', () => {
  const run = flaggedRun();
  assert.equal(stageOf(run), 'flagged');
  assert.deepEqual(sheetOf(run, {}).questions[0].flag, F);
  assert.equal(sheetOf(run, {}).stage, 'flagged');
  const open = runOf(report({ filled: [ent('Why us?', { key: 'override', value: 'No.' })], asked: [ent('Pronouns', { key: null })] }));
  open.answers = flaggedRun().answers;
  assert.equal(stageOf(open), 'answers', 'a required open question still comes first');
});

ok('a flag on an asked question shows too, and flagged beats review', () => {
  const run = runOf(report({ asked: [ent('Why us?', { key: null, kind: 'textarea' })] }));
  keepAnswer(run, 'Why us?', 'No.');
  assert.equal(stageOf(run), 'review');
  flagAnswer(run, 'Why us?', F);
  assert.equal(stageOf(run), 'flagged');
  assert.deepEqual(sheetOf(run, {}).questions[0].flag, F);
});

ok('Keep mine after the fill is typed and the stage is ready', () => {
  const run = flaggedRun();
  run.events.push({ ...fillEvent, at: AT });
  keepAnswer(run, 'Why us?', 'No.'); // later than the fill, same words
  const q = sheetOf(run, {}).questions[0];
  assert.equal(q.flag, undefined);
  assert.equal(q.typed, true);
  assert.equal(stageOf(run), 'ready');
});

ok('the same value kept for a question the fill found open is still untyped', () => {
  const run = runOf(report({ asked: [ent('Why us?', { key: null, kind: 'textarea', value: 'No.' })] }));
  keepAnswer(run, 'Why us?', 'No.');
  const q = sheetOf(run, {}).questions[0];
  assert.equal(q.typed, false);
  assert.equal(stageOf(run), 'review');
});

ok('Use this instead (a changed value) stays untyped and the flag is gone', () => {
  const run = flaggedRun();
  keepAnswer(run, 'Why us?', 'A full answer.');
  const q = sheetOf(run, {}).questions[0];
  assert.equal(q.typed, false);
  assert.equal(q.flag, undefined);
  assert.equal(stageOf(run), 'review');
});

ok('the hash ignores the flag and typed', () => {
  const run = flaggedRun();
  const a = sheetOf(run, {});
  const plain = flaggedRun(); delete plain.answers['why us'].flag;
  assert.equal(a.hash, sheetOf(plain, {}).hash);
  assert.equal(a.hash, sheetHash(a.questions.map(({ typed, yours, flag, ...q }) => q), null));
});

ok('blockerOf: an account event after the account wall names why it still stands', () => {
  const wall = { at: AT, type: 'account-wall' };
  const acct = (state) => ({ at: AT, type: 'account', host: 'x.com', state });
  for (const [state, want] of [['bad-login', 'login'], ['verify-email', 'email'], ['robot-check', 'captcha'], ['code', 'code'], ['needs-you', 'account'], ['error', 'account'], ['ok', 'account']]) {
    assert.equal(blockerOf(runOf(null, [wall, acct(state)])), want, state);
  }
  assert.equal(blockerOf(runOf(null, [acct('bad-login'), wall])), 'account', 'a newer wall supersedes an older account event');
  assert.equal(blockerOf(runOf(report({ wall: 'account: the user runs scripts/apply/account.mjs --all' }), [fillEvent, acct('verify-email')])), 'email');
});

ok('an account event changes neither stage nor the next fill', () => {
  const acct = { at: AT, type: 'account', host: 'x.com', state: 'bad-login' };
  assert.equal(stageOf(runOf(null, [{ at: AT, type: 'account-wall' }, acct])), 'computer');
  assert.equal(stageOf(runOf(report({ filled: [ent('First name', { value: 'Ada' })] }), [fillEvent, acct])), 'ready', 'an account event after a clean fill is not a state');
  assert.equal(blockerOf(runOf(report({ filled: [ent('First name', { value: 'Ada' })] }), [{ at: AT, type: 'account-wall' }, acct, fillEvent])), null, 'the next fill supersedes it');
});
