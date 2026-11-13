// form.mjs with no browser: begin's job state, record, finish, stop, ask,
// grant, note and use on a fixture data root, and the submit helpers its outcome uses.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rmSync, appendFileSync, writeFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { addJob, makeRoot, prepared, Q, report } from './fixtures/jobs-env.mjs';

// The companion's key (MORROW_ACT_KEY): send, confirm and allow need it.
const KEY = '0'.repeat(64);
import { readJob as readJobFile } from '../lib/store/job.mjs';
import { sameAnswer, warmForm, recordRefusal, clicksUnder } from '../lib/jobs/submit.mjs';
import { beginAgent, recordPage, finishAgent, refinishAgent } from '../lib/apply/record.mjs';
import { beginMorrow, startsOver, openAt, hostFiles, earlierBlock } from '../scripts/apply/form.mjs';
import { readJob, writeGrant, readGrant, updateJob } from '../lib/jobs/store.mjs';
import { siteOf } from '../lib/jobs/site.mjs';
import { doAct, hashOf } from '../lib/jobs/acts.mjs';

const form = (root, ...args) => spawnSync('node', ['scripts/apply/form.mjs', ...args], {
  env: { ...process.env, JOB_SEARCH_ROOT: root, APPLY_CDP_PORT: '1', MORROW_PIECE: '', MORROW_RUN: '' }, encoding: 'utf8', timeout: 20000,
});
const withRoot = (fn) => async () => {
  const root = makeRoot();
  try { await fn(root); } finally { rmSync(root, { recursive: true, force: true }); }
};

test('sameAnswer: case, spaces and punctuation aside, and never a number run together', () => {
  assert.ok(sameAnswer('Yes', 'yes.'));
  assert.ok(sameAnswer('51% to 75%', '51%  to 75%'));
  assert.ok(!sameAnswer('1-2 years', '12 years'));
  assert.ok(!sameAnswer('$90,000', '90000'));
  assert.ok(!sameAnswer('consent', 'Yes'));
  assert.ok(!sameAnswer('Yes', null));
});

// October 28, #834: Workday listed their skills in another order.
test('sameAnswer: a list is the same in any order, never with an item more or less', () => {
  const sent = 'Python (Programming Language); React.js; Structured Query Language (SQL); TypeScript';
  assert.ok(sameAnswer(sent, 'TypeScript; React.js; Python (Programming Language); Structured Query Language (SQL)'));
  assert.ok(!sameAnswer(sent, 'TypeScript; React.js; Python (Programming Language)'));
  assert.ok(!sameAnswer('A; B', 'A; C'));
  assert.ok(!sameAnswer('I currently work here; I currently work here', 'I currently work here'));
});

test('begin: a fresh Prepare starts the job over; going back to the open form keeps its steps and what they cleared', () => {
  const job = { num: 7 };
  const run = { morrow: { steps: [{ words: 'You sent it back with a note' }], cleared: ['Years'], confirmed: { sheet: 'x' } } };
  beginMorrow(run, job, true, 'prepare');
  assert.deepEqual(run.morrow.cleared, ['Years']);
  assert.deepEqual(run.morrow.confirmed, { sheet: 'x' });
  assert.deepEqual(run.morrow.steps.map(s => s.words), ['You sent it back with a note', 'Went back to the open form']);
  beginMorrow(run, job, true, 'prepare', { reopened: true });
  assert.deepEqual(run.morrow.cleared, ['Years']);
  assert.equal(run.morrow.steps.at(-1).words, 'Opened the form again');
  beginMorrow(run, job, false, 'prepare');
  assert.equal(run.morrow.cleared, undefined);
  assert.deepEqual(run.morrow.steps.map(s => s.words), ['Opened the application form']);
});

// October 28, #834: a second begin after Workday's error set their phone's steps back from 7 to 1.
test('begin: a second begin in one run goes on with its steps; the next run starts over', () => {
  const job = { num: 7 };
  const run = {};
  beginMorrow(run, job, false, 'prepare', { runId: 'r1' });
  run.morrow.steps.push({ words: 'Filled in page 1' });
  beginMorrow(run, job, false, 'prepare', { runId: 'r1' });
  assert.deepEqual(run.morrow.steps.map(s => s.words), ['Opened the application form', 'Filled in page 1', 'Opened the form again']);
  beginMorrow(run, job, false, 'prepare', { runId: 'r2' });
  assert.deepEqual(run.morrow.steps.map(s => s.words), ['Opened the application form']);
});

// October 29: a Send whose tab was gone opened the posting, not the form it had filled.
test('begin: only a Prepare\'s first begin starts over; going back opens where the form was left, on its own site', () => {
  const run = { morrow: { run: 'r1' }, pageUrl: 'https://recruit.globex.com/viRecruitSelfApply/RecApplicantViewExt.aspx?Tag=9' };
  assert.equal(startsOver(run, 'prepare', false, 'r2'), true);
  assert.equal(startsOver(run, 'prepare', false, 'r1'), false, 'a second begin in one run');
  assert.equal(startsOver(run, 'prepare', true, 'r2'), false, 'after their answer');
  assert.equal(startsOver(run, 'fix', false, 'r2'), false);
  assert.equal(startsOver(run, 'send', false, 'r2'), false);
  const form = 'https://www.globex.com/careers/apply?id=9';
  assert.equal(openAt(run, form, true), run.pageUrl);
  assert.equal(openAt(run, form, false), form, 'a Prepare opens the first page');
  assert.equal(openAt({ pageUrl: 'https://accounts.google.com/x' }, form, true), form, 'never another site');
  assert.equal(openAt({}, form, true), form);
});

test('warmForm: finished and recorded since the form last loaded; a page recorded after finish is not', () => {
  const run = { events: [], formOpened: '2026-10-28T20:30:00.000Z' };
  beginAgent(run, new Date('2026-10-28T20:30:01.000Z'));
  recordPage(run, 'https://x/apply', [{ label: 'City', value: 'Boulder' }]);
  assert.equal(warmForm(run), false);
  finishAgent(run, 'https://x/apply');
  assert.equal(warmForm(run), true);
  recordPage(run, 'https://x/apply', [{ label: 'City', value: 'Aurora' }]);
  assert.equal(warmForm(run), false);
  finishAgent(run, 'https://x/apply');
  assert.equal(warmForm({ ...run, formOpened: '2026-10-28T20:31:00.000Z' }), false);
  assert.equal(warmForm({ ...run, formOpened: undefined }), false);
});

test('refinishAgent: a row dropped after finish remakes the sheet; the fill event keeps its time and counts the rows left', () => {
  const run = { events: [] };
  beginAgent(run);
  recordPage(run, 'https://x/apply', [{ label: 'City', value: 'Boulder' }, { label: 'Create password', value: '', required: true }]);
  finishAgent(run, 'https://x/apply');
  const [event] = run.events.filter(e => e.type === 'fill');
  const at = event.at;
  assert.equal(event.filled, 1);
  run.agent.pages[0].questions.splice(1, 1);
  const fill = refinishAgent(run);
  assert.equal(run.events.filter(e => e.type === 'fill').length, 1, 'no second fill event');
  assert.equal(run.events.find(e => e.type === 'fill').at, at);
  assert.equal(run.lastFill, fill);
  assert.ok(!fill.failed.some(q => /password/i.test(q.label)) && !fill.asked.some(q => /password/i.test(q.label)));
});

// October 29, #2005: a Fix went over the form again and its record dropped nine guesses to none.
test('a page recorded again keeps a guess while its answer reads the same; a new answer is the record\'s own word', () => {
  const run = {};
  beginAgent(run);
  recordPage(run, 'https://x/apply', [{ label: 'Start date', value: '12/01/2026', unsure: true }, { label: 'GPA', value: '3.4', unsure: true }, { label: 'City', value: 'Aurora' }]);
  const r = recordPage(run, 'https://x/apply', [{ label: 'Start date', value: '12/01/2026' }, { label: 'GPA', value: '3.5' }, { label: 'City', value: 'Aurora' }, { label: 'County', value: 'Boulder' }]);
  assert.deepEqual(r, { n: 4, page: 1, again: true });
  assert.equal(run.agent.pages.length, 1);
  assert.deepEqual(run.agent.pages[0].questions.map(q => [q.label, q.value, !!q.unsure]),
    [['Start date', '12/01/2026', true], ['GPA', '3.5', false], ['City', 'Aurora', false], ['County', 'Boulder', false]]);
  assert.deepEqual(recordPage(run, 'https://x/apply#2', [{ label: 'Why us', value: 'x' }]), { n: 1, page: 2, again: false });
  // November 1: by what the page shows, a label recorded earlier is no reason to go back to that page (Workday's
  // step 5 went to page 1), and a second fill on one page is that page (an Oracle section made two).
  const wd = { key: '9', num: 9, events: [] };
  recordPage(wd, 'https://x/apply', [{ label: 'Country', value: 'US' }, { label: 'City', value: 'Boulder' }], ['Country', 'City']);
  assert.deepEqual(recordPage(wd, 'https://x/apply', [{ label: 'Gender', value: 'Male' }, { label: 'Country', value: 'US' }], ['Gender', 'Veteran', 'Country']), { n: 2, page: 2, again: false });
  assert.deepEqual(recordPage(wd, 'https://x/apply', [{ label: 'Veteran', value: 'no' }], ['Gender', 'Veteran', 'Country']), { n: 1, page: 2, again: true });
  assert.deepEqual(wd.agent.pages.map(p => p.questions.map(q => q.label)), [['Country', 'City'], ['Gender', 'Country', 'Veteran']]);
});

// October 28, #1843 Oracle: "The e-signature isn't valid" is a refusal in the site's words, not an unknown send.
test('a refusal the site states is recorded and counted under their Send', () => {
  const run = { pendingSubmit: { state: 'invalid' }, events: [] };
  assert.equal(recordRefusal(run, { errors: ["The e-signature isn't valid."], url: 'u' }, '2026-10-29T03:01:00Z'), 1);
  assert.equal(run.pendingSubmit, undefined);
  assert.deepEqual(run.refusals, [{ at: '2026-10-29T03:01:00Z', errors: ["The e-signature isn't valid."], url: 'u' }]);
  assert.equal(clicksUnder(run, { at: '2026-10-29T03:00:00Z' }), 1);
  assert.equal(clicksUnder(run, { at: '2026-10-29T03:02:00Z' }), 0, 'refusals under an earlier Send do not count');
});

test('siteOf names the board', () => {
  assert.equal(siteOf('https://boards.greenhouse.io/a/jobs/1', 'greenhouse'), 'Greenhouse');
});

test('a host reads its own notes and each wider domain\'s', () => {
  assert.deepEqual(hostFiles('careers.acme.com'), ['careers.acme.com.md', 'acme.com.md']);
  assert.deepEqual(hostFiles('localhost'), []);
});

test('earlier on this job: the last steps, their open notes, refusals and answered asks', () => {
  const run = { refusals: [{ at: '2026-10-29T03:01:00Z', errors: ['Phone is invalid'] }],
    morrow: { notes: [{ label: 'Salary', text: 'Say 90000' }, { text: 'done one', done: true }], answered: [{ labels: ['County'], at: '2026-10-29T02:00:00Z' }] } };
  const steps = Array.from({ length: 20 }, (_, i) => ({ words: `step ${i}`, at: '2026-10-29T01:00:00Z' }));
  const text = earlierBlock(run, steps).join('\n');
  assert.doesNotMatch(text, /step 4\b/);
  assert.match(text, /step 5\b/);
  assert.match(text, /step 19/);
  assert.match(text, /Their note on "Salary": Say 90000/);
  assert.doesNotMatch(text, /done one/);
  assert.match(text, /refused it: Phone is invalid/);
  assert.match(text, /they answered: County/);
  assert.deepEqual(earlierBlock({}, []), ['## Earlier on this job', '(nothing yet)']);
});

// October 27: only 3 of #850's 8 lists were recorded with their options.
test('record: the agent\'s list is the page\'s record; a list without options and a required question with no value are named', withRoot((root) => {
  prepared(root, 7, [Q.first]);
  const page = [{ label: 'State', kind: 'select', required: true, value: 'Ohio', source: 'profile' },
    { label: 'Gender', kind: 'radio', required: false, value: null, options: ['Male', 'Female'], source: 'profile' },
    { label: 'County', kind: 'text', required: true, value: null, source: 'profile' }];
  let r = form(root, 'record', '7', JSON.stringify(page), '--url', 'https://boards.greenhouse.io/eta/jobs/7#2');
  assert.equal(r.status, 0, r.stderr + r.stdout);
  assert.match(r.stdout, /^#7: page 2, 3 question\(s\) recorded for https:\/\/boards\.greenhouse\.io\/eta\/jobs\/7#2/);
  assert.match(r.stdout, /1 choice question\(s\) without their options \("State"\)/);
  assert.match(r.stdout, /required with no value: "County"/);
  const run = readJob(7, root);
  assert.deepEqual(run.agent.pages.at(-1).questions.map(q => [q.label, q.value]), [['State', 'Ohio'], ['Gender', null], ['County', null]]);
  assert.equal(run.pageUrl, 'https://boards.greenhouse.io/eta/jobs/7#2');
  assert.equal(run.morrow.steps.at(-1).words, 'Filled in page 2 (3 questions)');
  // No --url and no browser: the page it was last on. The page recorded again with its options is the same
  // page, updated where its questions stand (#2005: it read as a page 2 of a one-page form).
  r = form(root, 'record', '7', JSON.stringify([{ ...page[0], options: ['Ohio', 'Texas'] }]));
  assert.equal(r.status, 0, r.stderr + r.stdout);
  assert.match(r.stdout, /page 2, 1 question\(s\) recorded again \(updated where they stand\) for https:\/\/boards\.greenhouse\.io\/eta\/jobs\/7#2/);
  assert.doesNotMatch(r.stdout, /without their options/);
  const again = readJob(7, root);
  assert.equal(again.agent.pages.length, run.agent.pages.length);
  assert.deepEqual(again.agent.pages.at(-1).questions.map(q => [q.label, q.options]), [['State', ['Ohio', 'Texas']], ['Gender', ['Male', 'Female']], ['County', []]]);
  assert.equal(again.morrow.steps.at(-1).words, 'Updated page 2 (1 question)');
  assert.equal(form(root, 'record', '7', 'not json').status, 2);
  assert.equal(form(root, 'record', '7', '[]').status, 2);
}));

// October 28, #1442: Field of Study took one major where they sent two. In a Send that answer goes as the page
// holds it, with the agent's reason: the sheet keeps what they sent, the Applied page shows what went.
test('record in a Send: "why" keeps their answer on the sheet and what went in accepted', withRoot((root) => {
  prepared(root, 7, [Q.first]);
  writeGrant(7, 'c'.repeat(64), root, [['Field of Study', 'Computer Science; Data Analytics'], ['First name', 'Ada']]);
  const r = form(root, 'record', '7', JSON.stringify([
    { label: 'Field of Study', kind: 'select', value: 'Computer Science', options: ['Computer Science', 'Data Analytics'], source: 'kept', why: 'the list takes one major' },
    { label: 'Degree', kind: 'text', value: 'BS', source: 'profile', why: 'x' },
  ]));
  assert.equal(r.status, 0, r.stderr + r.stdout);
  assert.match(r.stdout, /"Degree" has a "why" but is not one of the answers they sent/);
  const run = readJob(7, root);
  const { at, ...went } = run.morrow.accepted['Field of Study'];
  assert.deepEqual(went, { sent: 'Computer Science; Data Analytics', holds: 'Computer Science', why: 'the list takes one major' });
  assert.ok(at);
  assert.equal(run.morrow.accepted.Degree, undefined);
  assert.deepEqual(run.agent.pages.at(-1).questions.map(q => [q.label, q.value]), [['Field of Study', 'Computer Science; Data Analytics'], ['Degree', 'BS']]);
  assert.ok(run.morrow.steps.some(s => s.words === 'Field of Study: the form holds "Computer Science" for your "Computer Science; Data Analytics"; the list takes one major'));
}));

test('finish turns the record into their sheet; with nothing recorded it says so', withRoot(async (root) => {
  const { buildJobs } = await import('../lib/jobs/list.mjs');
  let r = form(root, 'finish', '7');
  assert.equal(r.status, 2);
  assert.match(r.stdout, /nothing recorded yet/);
  assert.equal(form(root, 'record', '7', JSON.stringify([Q.first, Q.salary])).status, 0);
  r = form(root, 'finish', '7');
  assert.equal(r.status, 0, r.stderr + r.stdout);
  assert.match(r.stdout, /^#7 \w+.*: 2 questions, 0 drafted, 0 open/);
  assert.equal(readJob(7, root).morrow.steps.at(-1).words, 'Filled in every page, up to the submit control');
  assert.ok(readJob(7, root).agent.finished);
  assert.ok(buildJobs({ root }).jobs.find(j => j.num === 7));
}));

test('stop: closed, no-form and other, each a state on their phone; nothing else is a stop', withRoot(async (root) => {
  const { buildJobs } = await import('../lib/jobs/list.mjs');
  for (const n of [7, 8, 9]) prepared(root, n, [Q.first]);
  assert.equal(form(root, 'stop', '7', 'closed', 'This job is no longer available').status, 0);
  assert.equal(form(root, 'stop', '8', 'no-form', 'a job-alert signup only').status, 0);
  const r = form(root, 'stop', '9', 'other', 'Requires US citizenship: must be a U.S. citizen');
  assert.equal(r.status, 0, r.stderr + r.stdout);
  for (const kind of ['captcha', 'account', 'login', 'field', 'terms']) assert.equal(form(root, 'stop', '9', kind, 'x').status, 2, kind);
  const jobs = Object.fromEntries(buildJobs({ root }).jobs.map(j => [j.num, j]));
  assert.deepEqual([jobs[7].state, jobs[7].closedWhy], ['closed', 'This job is no longer available']);
  assert.deepEqual([jobs[8].state, jobs[8].ask.words], ['stuck', 'No application form found']);
  assert.deepEqual([jobs[9].state, jobs[9].ask.words], ['stuck', 'Requires US citizenship: must be a U.S. citizen']);
  assert.equal(readJob(9, root).morrow.steps.at(-1).words, 'Stopped: Requires US citizenship: must be a U.S. citizen');
  // The agent's words stand as it wrote them: no word in them turns into a stock reason or a robot check.
  const said = { 1: 'Account settings page keeps reloading; the terms link is broken', 2: 'A robot check returns after every page and the email code never arrives' };
  for (const [n, why] of Object.entries(said)) {
    prepared(root, Number(n), [Q.first]);
    assert.equal(form(root, 'stop', n, 'other', why).status, 0);
  }
  const later = Object.fromEntries(buildJobs({ root }).jobs.map(j => [j.num, j]));
  for (const [n, why] of Object.entries(said)) assert.deepEqual([later[n].state, later[n].ask.words], ['stuck', why]);
}));

test('grant: their Send stands (exit 0) or not (exit 2)', withRoot((root) => {
  prepared(root, 7, [Q.first]);
  let r = form(root, 'grant', '7');
  assert.equal(r.status, 2);
  assert.match(r.stdout, /no Send stands.*do not press the submit control/i);
  writeGrant(7, 'c'.repeat(64), root, [['First name', 'Ada']]);
  r = form(root, 'grant', '7');
  assert.equal(r.status, 2, 'An unsigned legacy grant requires a fresh owner Send');
  assert.equal(doAct('send', { nums: [7], sheet: hashOf(7, root) }, { root, key: KEY }).ok, true);
  r = form(root, 'grant', '7');
  assert.equal(r.status, 0, r.stderr + r.stdout);
  assert.match(r.stdout, /^#7: their Send of \d\d:\d\d stands/);
}));

// What the site did is the agent's reading of the page; no pattern decides it (October 29).
test('outcome with no reading asks for one and records nothing', withRoot((root) => {
  prepared(root, 7, [Q.first]);
  const r = form(root, 'outcome', '7');
  assert.equal(r.status, 2, r.stderr + r.stdout);
  assert.match(r.stdout, /Read the page \(and their mail\), then say what the site did: outcome 7 --sent/);
  assert.equal(readJob(7, root).submitted, undefined);
}));

test('outcome records the agent\'s reading: sent with or without their Send, refused, unclear', withRoot((root) => {
  prepared(root, 7, [Q.first]);
  prepared(root, 8, [Q.first]);
  writeGrant(8, 'c'.repeat(64), root, [['First name', 'Ada']]);
  let r = form(root, 'outcome', '7', '--sent', 'Thank you for applying');
  assert.equal(r.status, 0, r.stderr + r.stdout);
  let run = readJob(7, root);
  assert.equal(run.submitted.evidence, 'Thank you for applying');
  assert.equal(run.submitted.withoutSend, true);
  assert.equal(run.morrow.steps.at(-1).words, 'Sent the application without your Send');
  r = form(root, 'outcome', '8', '--sent', 'Application received');
  run = readJob(8, root);
  assert.match(run.morrow.steps.at(-1).words, /^Sent the application under your Send of \d\d:\d\d$/);
  assert.equal(readGrant(8, root), null);
  r = form(root, 'outcome', '9', '--refused', 'Phone is invalid');
  assert.equal(r.status, 2);
  assert.deepEqual(readJob(9, root).refusals.map(x => x.errors), [['Phone is invalid']]);
  r = form(root, 'outcome', '6', '--unclear', 'A link to the form is coming by email');
  assert.equal(r.status, 2);
  assert.match(r.stdout, /not known to be sent: A link to the form is coming by email\. Their Send stays/);
  assert.equal(readJob(6, root).submitted, undefined);
}));

test('note: a line per lesson in the site\'s file, or its ATS\'s with --ats', withRoot((root) => {
  let r = form(root, 'note', '2', 'lists match words: type one word then Enter');
  assert.equal(r.status, 0, r.stderr + r.stdout);
  assert.match(r.stdout, /noted in data\/sites\/beta\.wd1\.myworkdayjobs\.com\.md/);
  form(root, 'note', '2', 'date boxes take digits typed');
  const host = readFileSync(join(root, 'data', 'sites', 'beta.wd1.myworkdayjobs.com.md'), 'utf8');
  assert.match(host, /^# beta\.wd1\.myworkdayjobs\.com\n\n- \d{4}-\d\d-\d\d #2: lists match words: type one word then Enter\n- \d{4}-\d\d-\d\d #2: date boxes take digits typed\n$/);
  r = form(root, 'note', '2', 'a VPS error clears by opening the form again', '--ats');
  assert.equal(r.status, 0, r.stderr + r.stdout);
  assert.match(readFileSync(join(root, 'data', 'sites', 'workday.md'), 'utf8'), /#2: a VPS error clears by opening the form again/);
  assert.equal(form(root, 'note', '2').status, 2);
  // One file per site (www.acme.com.md was once written beside acme.com.md).
  assert.equal(form(root, 'use', '1', 'https://www.acme.com/apply-now/?jobcode=1').status, 0);
  r = form(root, 'note', '1', 'Phone takes digits only');
  assert.match(r.stdout, /noted in data\/sites\/acme\.com\.md/);
}));

test('use: the employer\'s posting for a LinkedIn row; begin on a LinkedIn row says to use it, before any browser', withRoot((root) => {
  const linkedin = 'https://www.linkedin.com/jobs/view/123';
  assert.equal(addJob(root, { company: 'Xi', role: 'LinkedIn One', url: linkedin, reportText: report(15, 'Xi').replace(/https:\/\/boards\.greenhouse\.io\S+/, linkedin) }), 15);
  let r = form(root, 'begin', '15');
  assert.equal(r.status, 2);
  assert.match(r.stdout, /points at LinkedIn.*form\.mjs use 15 <url>/);
  r = form(root, 'stop', '15', 'no-form', 'no employer posting');
  assert.equal(r.status, 0, r.stderr + r.stdout);
  assert.match(r.stdout, /^#15 /);
  r = form(root, 'use', '15', 'https://boards.greenhouse.io/xi/jobs/4242', 'from', 'the', 'company', 'site');
  assert.equal(r.status, 0, r.stderr + r.stdout);
  const xi = readJobFile(root, 15);
  assert.equal(xi.applyUrl, 'https://boards.greenhouse.io/xi/jobs/4242');
  assert.match(xi.notes, /apply at https:\/\/boards\.greenhouse\.io\/xi\/jobs\/4242 \(from the company site\)$/);
  assert.equal(form(root, 'use', '15', 'not-a-url').status, 2);
  for (const bad of ['http://10.0.0.5:9339/apply', 'http://[::ffff:127.0.0.1]/apply', 'http://169.254.169.254/latest']) {
    const refused = form(root, 'use', '15', bad);
    assert.equal(refused.status, 2, bad);
    assert.match(refused.stdout + refused.stderr, /not a public page/, bad);
  }
  assert.equal(readJobFile(root, 15).applyUrl, 'https://boards.greenhouse.io/xi/jobs/4242', 'a refused address is not kept');
  assert.doesNotMatch(r.stdout, /same posting/);
  // November 1: #1756 was #1361's LinkedIn copy; the form address names the row that has that posting.
  r = form(root, 'use', '15', 'https://beta.wd1.myworkdayjobs.com/en-US/Careers/job/Denver/Engineer_R1/apply/applyManually');
  assert.equal(r.status, 0, r.stderr + r.stdout);
  assert.match(r.stdout, /\nThe same posting is on #2 \(Beta, evaluated\): this row may be its copy\.$/m);
}));

test('form.mjs ask writes the ask once; a ruled or refused one says so', withRoot((root) => {
  prepared(root, 7, [Q.first]);
  let r = form(root, 'ask', '7', 'allow', 'Click Submit on Portal Specific Forms, step 4 of 5');
  assert.equal(r.status, 0, r.stderr + r.stdout);
  assert.match(r.stdout, /End your run now/);
  const ask = readJob(7, root).morrow.ask;
  assert.deepEqual([ask.kind, ask.words], ['allow', 'Click Submit on Portal Specific Forms, step 4 of 5']);
  updateJob(7, (m) => { m.denied = [{ words: 'Pay a fee', instead: 'skip it.' }]; delete m.ask; }, root);
  r = form(root, 'ask', '7', 'allow', 'Pay a fee');
  assert.match(r.stdout, /said no.*skip it\. Go on/);
  assert.equal(readJob(7, root).morrow.ask, undefined);
  assert.equal(form(root, 'ask', '7', 'nope', 'x').status, 2);
  form(root, 'ask', '7', 'stuck', 'Save and Continue fails on step 4');
  assert.equal(readJob(7, root).morrow.ask.kind, 'stuck');
}));

test('the companion\'s agent-ask makes the ask; allow clears it and gives its words', async () => {
  const { doAct } = await import('../lib/jobs/acts.mjs');
  const { buildJobs } = await import('../lib/jobs/list.mjs');
  const root = makeRoot();
  try {
    assert.equal(doAct('agent-ask', { nums: [1], kind: 'allow', words: 'Click Submit on step 4' }, { root }).ok, true);
    assert.equal(doAct('agent-ask', { nums: [1], kind: 'nope', words: 'x' }, { root }).ok, false);
    assert.equal(buildJobs({ root }).jobs.find(j => j.num === 1).state, 'allow');
    assert.deepEqual(doAct('allow', { nums: [1] }, { root, key: KEY }), { ok: true, words: 'Click Submit on step 4' });
    assert.equal(readJob(1, root).morrow.ask, undefined);
    assert.equal(readJob(1, root).morrow.allowed[0].words, 'Click Submit on step 4');
    assert.deepEqual(doAct('allow', { nums: [1] }, { root, key: KEY }), { ok: false, why: 'That step isn\'t waiting any more.' });
  } finally { rmSync(root, { recursive: true, force: true }); }
});

// A stale Allow once came back ok with no words, and the next run was told it might press "that step".
test('allow, deny and did answer only the ask that is waiting: a stale id refuses and the ask stays', async () => {
  const { doAct } = await import('../lib/jobs/acts.mjs');
  const root = makeRoot();
  try {
    const { ask } = doAct('agent-ask', { nums: [1], kind: 'allow', words: 'Click Submit on step 4' }, { root });
    for (const kind of ['allow', 'deny', 'did']) {
      assert.deepEqual(doAct(kind, { nums: [1], ask: 'ask-1-old' }, { root, key: KEY }), { ok: false, why: 'That step isn\'t waiting any more.' }, kind);
      assert.equal(readJob(1, root).morrow.ask.id, ask, kind);
    }
    assert.deepEqual(doAct('did', { nums: [1], ask }, { root }), { ok: true, words: 'Click Submit on step 4' });
    for (const kind of ['allow', 'deny', 'did']) assert.equal(doAct(kind, { nums: [1] }, { root, key: KEY }).ok, false, kind);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

// October 28, #750: "If yes, what percent?" reached them with no question above it and no answer offered.
test('form.mjs ask answer writes each question with what it follows and the agent\'s answer; the list carries them', async () => {
  const { buildJobs } = await import('../lib/jobs/list.mjs');
  const root = makeRoot();
  try {
    prepared(root, 7, [Q.first]);
    const questions = [
      { label: 'County', kind: 'text', required: true, proposed: 'Boulder', why: 'not on file; their ZIP 99999 is in Boulder County' },
      { label: 'If yes, what percent?', kind: 'radio', options: ['0-25%', '26-50%', '51-75%'], context: 'Follows "Are you willing to travel?" (answered Yes)', proposed: '26-50%' },
      { label: 'Earliest start date', kind: 'date', proposed: 'November 25, 2026' },
    ];
    let r = form(root, 'ask', '7', 'answer', JSON.stringify(questions));
    assert.equal(r.status, 0, r.stderr + r.stdout);
    const ask = readJob(7, root).morrow.ask;
    assert.equal(ask.kind, 'answer');
    assert.equal(ask.words, 'County; If yes, what percent?; Earliest start date');
    assert.deepEqual(ask.questions.map(q => [q.kind, q.options, q.required]), [['text', [], true], ['radio', ['0-25%', '26-50%', '51-75%'], true], ['date', [], true]]);
    assert.deepEqual(ask.questions.map(q => [q.context, q.proposed, q.why]), [
      [undefined, 'Boulder', 'not on file; their ZIP 99999 is in Boulder County'],
      ['Follows "Are you willing to travel?" (answered Yes)', '26-50%', undefined],
      [undefined, 'November 25, 2026', undefined],
    ]);
    const job = buildJobs({ root }).jobs.find(j => j.num === 7);
    assert.equal(job.state, 'answer');
    assert.deepEqual(job.ask.questions, ask.questions, 'why goes to the phone (protocol §5)');
    r = form(root, 'ask', '7', 'answer', 'County');
    assert.equal(r.status, 2);
    r = form(root, 'ask', '7', 'answer', '[{"kind":"text"}]');
    assert.equal(r.status, 2);
    r = form(root, 'ask', '7', 'answer', '[{"label":"County"}]');
    assert.equal(r.status, 2);
    assert.match(r.stdout + r.stderr, /"County" has no "proposed"/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('answered keeps their answers for the job, remembers the ticked one, and clears the ask once', async () => {
  const { doAct } = await import('../lib/jobs/acts.mjs');
  const { loadStore } = await import('../lib/jobs/your-answers.mjs');
  const root = makeRoot();
  try {
    prepared(root, 7, [Q.first]);
    form(root, 'ask', '7', 'answer', JSON.stringify([{ label: 'County', proposed: 'Boulder' }, { label: 'Earliest start date', kind: 'date', proposed: 'November 25, 2026' }]));
    const { id } = readJob(7, root).morrow.ask;
    assert.equal(doAct('answered', { nums: [7], ask: 'ask-7-0', typed: [{ label: 'County', value: 'Boulder' }] }, { root }).ok, false);
    const typed = [
      { label: 'County', value: 'Boulder', remember: true },
      { label: 'Earliest start date', value: 'November 24, 2026', remember: false },
      { label: 'Not asked', value: 'x', remember: true },
    ];
    const r = doAct('answered', { nums: [7], ask: id, typed }, { root });
    assert.equal(r.ok, true, r.why);
    const run = readJob(7, root);
    assert.equal(run.morrow.ask, undefined);
    assert.equal(run.answers.county.value, 'Boulder');
    assert.equal(run.answers.county.source, 'you');
    assert.ok(Object.values(run.answers).some(a => a.label === 'Earliest start date' && a.value === 'November 24, 2026'));
    assert.ok(!Object.values(run.answers).some(a => a.label === 'Not asked'));
    const kept = loadStore(root).items.map(i => i.name);
    assert.ok(kept.includes('County') && !kept.includes('Earliest start date'));
    assert.equal(doAct('answered', { nums: [7], ask: id, typed }, { root }).ok, false);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

// The review (November 3): every phone act had a test here but prepare.
test('prepare takes a dropped job back and marks Needs an account only when the tap said so', async () => {
  const { doAct } = await import('../lib/jobs/acts.mjs');
  const { buildJobs } = await import('../lib/jobs/list.mjs');
  const root = makeRoot();
  const listed = () => buildJobs({ root }).jobs.find(j => j.num === 1);
  try {
    assert.deepEqual(doAct('drop', { nums: [1] }, { root }), { ok: true });
    assert.equal(listed().state, 'dropped');
    assert.deepEqual(doAct('prepare', { nums: [1] }, { root }), { ok: true });
    assert.notEqual(listed().state, 'dropped');
    assert.equal(listed().accountOk, false);
    assert.deepEqual(doAct('prepare', { nums: [1], account: true }, { root }), { ok: true });
    assert.equal(listed().accountOk, true);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
