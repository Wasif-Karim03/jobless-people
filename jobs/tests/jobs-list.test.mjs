// The jobs list (lib/jobs/list.mjs, scripts/apply/jobs.mjs list): every
// state and field of the protocol's job table, from a fixture root. Offline.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { makeRoot, prepared, Q, report } from './fixtures/jobs-env.mjs';
import { buildJobs } from '../lib/jobs/list.mjs';
import { updateJob, setAsk } from '../lib/jobs/store.mjs';
import { runClosedCheck } from '../lib/jobs/closed.mjs';
import { addRule } from '../lib/jobs/your-answers.mjs';
import { doAct } from '../lib/jobs/acts.mjs';
import { dueNow, stampDaily } from '../scripts/apply/jobs.mjs';
import { listJobs } from '../lib/apply/jobs.mjs';
import { paths } from '../lib/root.mjs';
import { readJob as readJobFile } from '../lib/store/job.mjs';
import { bumpEpoch } from '../lib/store/stamp.mjs';
import { changeJob, updateRun, withStore } from '../lib/store/write.mjs';

const rmAll = (root) => rmSync(root, { recursive: true, force: true });

function world() {
  const root = makeRoot();
  updateJob(3, (m) => { m.dropped = { at: '2026-10-26T01:00:00Z' }; }, root);
  updateJob(5, (m) => { setAsk(m, 5, 'allow', 'Sign in with Google on Workday', { site: 'Workday', at: '2026-10-26T02:00:00Z' }); }, root);
  prepared(root, 6, [Q.first]);
  updateJob(6, (m) => { setAsk(m, 6, 'robot', 'Robot check on the apply page', { site: 'Greenhouse', at: '2026-10-26T03:00:00Z' }); }, root);
  prepared(root, 7, [Q.first, Q.salary, Q.why]);
  prepared(root, 8, [Q.first, Q.guess]);
  return root;
}
const byNum = (list) => Object.fromEntries(list.jobs.map(j => [j.num, j]));

test('every state of the table, from the files', async () => {
  const root = world();
  try {
    await runClosedCheck([{ num: 4, url: 'https://boards.greenhouse.io/delta/jobs/4' }], { root, apiCheck: async () => ({ result: 'expired', code: 'greenhouse_api_gone' }), fetchPage: async () => null });
    const work = { 9: { state: 'preparing', live: 'Filling the form, page 2 of 4', since: '2026-10-27T01:00:00Z' } };
    const jobs = byNum(buildJobs({ root, work, now: new Date('2026-10-27T12:00:00Z') }));
    assert.equal(jobs[1].state, 'new');
    assert.equal(jobs[2].state, 'account');
    assert.equal(jobs[3].state, 'dropped');
    assert.deepEqual([jobs[4].state, jobs[4].closedWhy], ['closed', "Greenhouse says it's closed"]);
    assert.deepEqual([jobs[5].state, jobs[5].ask.words, jobs[5].ask.site, jobs[5].ask.remember], ['allow', 'Sign in with Google on Workday', 'Workday', true]);
    assert.equal(jobs[5].since, '2026-10-26T02:00:00Z');
    assert.equal(jobs[6].state, 'robot');
    assert.match(jobs[6].ask.words, /^Robot check/);
    assert.ok(jobs[6].ask.id.startsWith('ask-6-'));
    assert.equal(jobs[7].state, 'ready');
    assert.equal(jobs[8].state, 'check');
    assert.equal(jobs[8].unsure, 1);
    assert.equal(jobs[8].fixed, false);
    assert.deepEqual([jobs[9].state, jobs[9].live], ['preparing', 'Filling the form, page 2 of 4']);
    assert.equal(jobs[14], undefined, 'a Skip is not in the list');
    assert.equal(Object.keys(jobs).length, 13);
  } finally { rmAll(root); }
});

test('a job scored below 3.5 stays off Morrow even when its report says Apply; the store keeps it', () => {
  const root = makeRoot();
  try {
    const at = (score) => {
      withStore(root, () => changeJob(root, 14, (j) => ({ ...j, score, decision: 'apply' })));
      writeFileSync(join(paths(root).job(14), 'report.md'), report(14, 'Nu', { score, decision: 'Apply' }));
      return byNum(buildJobs({ root, now: new Date('2026-10-27T12:00:00Z') }))[14];
    };
    assert.equal(at(3.4), undefined);
    assert.ok(readJobFile(root, 14), 'still in the store');
    assert.equal(at(3.5)?.state, 'new');
  } finally { rmAll(root); }
});

test('the deck\'s bar is the profile\'s tracker.deck_min_score, 3.5 when it has none; the evaluate bar is not it', () => {
  const root = makeRoot();
  try {
    withStore(root, () => changeJob(root, 14, (j) => ({ ...j, score: 3.2, decision: 'apply' })));
    writeFileSync(join(paths(root).job(14), 'report.md'), report(14, 'Nu', { score: 3.2, decision: 'Apply' }));
    const at = () => byNum(buildJobs({ root, now: new Date('2026-10-27T12:00:00Z') }))[14];
    assert.equal(at(), undefined, 'out at the default bar');
    writeFileSync(join(root, 'config', 'profile.yml'), 'tracker:\n  min_score: 3.0\n');
    assert.equal(at(), undefined, 'tracker.min_score (the evaluate bar) alone leaves it out');
    writeFileSync(join(root, 'config', 'profile.yml'), 'tracker:\n  min_score: 3.0\n  deck_min_score: 3.0\n');
    assert.equal(at()?.state, 'new', 'in at a 3.0 deck bar');
  } finally { rmAll(root); }
});

test('the posting link and the apply link both come from job.json', () => {
  const root = makeRoot();
  try {
    const job = listJobs({ root }).find(j => j.num === 2);
    assert.deepEqual([job.postingUrl, job.url], ['https://boards.greenhouse.io/beta/jobs/2', 'https://beta.wd1.myworkdayjobs.com/en-US/Careers/job/Denver/Engineer_R1']);
    const one = listJobs({ root }).find(j => j.num === 1);
    assert.deepEqual([one.postingUrl, one.url, one.ats], ['https://boards.greenhouse.io/alpha/jobs/1', 'https://boards.greenhouse.io/alpha/jobs/1', 'greenhouse']);
  } finally { rmAll(root); }
});

test('a line, a send and a fix come from the companion', () => {
  const root = world();
  try {
    const jobs = byNum(buildJobs({ root, work: { 1: { state: 'line', line: 2 }, 7: { state: 'sending', live: 'Signing in' }, 8: { state: 'fixing' }, 2: { state: 'making' } } }));
    assert.deepEqual([jobs[1].state, jobs[1].line], ['line', 2]);
    assert.equal(jobs[7].state, 'sending');
    assert.equal(jobs[8].state, 'fixing');
    assert.equal(jobs[2].state, 'making');
  } finally { rmAll(root); }
});

test('the job table fields', () => {
  const root = world();
  try {
    const j = byNum(buildJobs({ root }))[7];
    assert.equal(j.company, 'Eta');
    assert.equal(j.role, 'Ready One');
    assert.equal(j.score, 4.4);
    assert.deepEqual(j.why, ['SQL', 'Python']);
    assert.equal(j.workMode, 'Hybrid');
    assert.match(j.sheet, /^[0-9a-f]{64}$/);
    assert.equal(j.resume, 'data/jobs/7/resume.pdf');
    assert.equal(j.report, 'data/jobs/7/report.md');
    assert.equal(j.url, 'https://boards.greenhouse.io/eta/jobs/7');
    assert.equal(j.site, 'Greenhouse');
    assert.equal(j.steps, 0);
    assert.ok(j.since);
  } finally { rmAll(root); }
});

test('Applied is sent, with the day it went; the retired stages are gone', () => {
  const root = world();
  try {
    withStore(root, () => updateRun(root, 10, (run) => { run.submitted = { at: '2026-10-11T02:00:00Z' }; }));
    const jobs = byNum(buildJobs({ root }));
    assert.deepEqual([jobs[10].state, jobs[10].sentAt], ['sent', '2026-10-10']);
    assert.deepEqual([jobs[11].state, jobs[12].state, jobs[13].state], ['sent', 'sent', 'sent']);
    for (const j of [10, 11, 12, 13]) assert.equal(jobs[j].reply ?? jobs[j].stageAt, undefined);
    for (const act of ['stage', 'mail-stage', 'add-reply', 'contacted', 'draft', 'write-begin', 'write-fail']) {
      assert.match(doAct(act, { nums: [10], stage: 'interview' }, { root }).why ?? '', /isn't something the computer does/, act);
    }
  } finally { rmAll(root); }
});

test('the list carries the epoch, and a new epoch shows in the next list', () => {
  const root = makeRoot();
  try {
    assert.equal(buildJobs({ root }).epoch, 1);
    bumpEpoch(root);
    assert.equal(buildJobs({ root }).epoch, 2);
  } finally { rmAll(root); }
});

test('the companion\'s fields ride on every job: account, fixing, walked to submit, tab', () => {
  const root = world();
  try {
    updateJob(7, (m, run) => { m.accountOk = true; m.fixing = { at: '2026-10-27T01:00:00Z' }; (m.steps ||= []).push({ command: 'form.mjs finish 7', at: '2026-10-27T02:00:00Z' }); run.tabId = 41; }, root);
    const jobs = byNum(buildJobs({ root }));
    assert.deepEqual([jobs[7].accountOk, jobs[7].fixing, jobs[7].walkedToSubmitAt, jobs[7].tabId], [true, { at: '2026-10-27T01:00:00Z' }, '2026-10-27T02:00:00Z', 41]);
    assert.deepEqual([jobs[1].accountOk, jobs[1].fixing, jobs[1].walkedToSubmitAt, jobs[1].tabId], [false, null, null, null]);
  } finally { rmAll(root); }
});

test('applied before: a new job for a company and role already applied to says when', () => {
  const root = world();
  try {
    const jobs = byNum(buildJobs({ root }));
    assert.equal(jobs[1].applied, '2026-09-01');
    assert.equal(jobs[2].applied, undefined);
  } finally { rmAll(root); }
});

test('Put back is New again; a put-back closed job is not closed by the next check', async () => {
  const root = world();
  try {
    const gone = { root, apiCheck: async () => ({ result: 'expired', code: 'greenhouse_api_gone' }), fetchPage: async () => null };
    await runClosedCheck([{ num: 4, url: 'https://boards.greenhouse.io/delta/jobs/4' }], gone);
    assert.equal(byNum(buildJobs({ root }))[4].state, 'closed');
    doAct('put-back', { nums: [4, 3] }, { root });
    let jobs = byNum(buildJobs({ root }));
    assert.deepEqual([jobs[4].state, jobs[3].state], ['new', 'new']);
    await runClosedCheck([{ num: 4, url: 'https://boards.greenhouse.io/delta/jobs/4' }], gone);
    assert.equal(byNum(buildJobs({ root }))[4].state, 'new');
  } finally { rmAll(root); }
});

test('a tidy that merged nothing is stamped and not due again for a week', () => {
  const root = makeRoot();
  try {
    addRule('Are you currently an Ohio resident?: Yes', { root });
    addRule('Are you currently a U. S. citizen?: No', { root });
    assert.equal(dueNow({ root }).tidy, true);
    stampDaily('tidy', { root });
    assert.equal(dueNow({ root }).tidy, false);
    assert.equal(dueNow({ root, now: Date.now() + 8 * 86400000 }).tidy, true);
  } finally { rmAll(root); }
});

test('a rule that may apply to ready jobs: words and the numbers, until they are fixed', () => {
  const root = world();
  try {
    assert.equal(buildJobs({ root }).rule, undefined);
    addRule('Keep cover letters under 200 words', { root, now: new Date(Date.now() + 60000).toISOString() });
    const rule = buildJobs({ root }).rule;
    assert.equal(rule.words, 'Keep cover letters under 200 words');
    assert.deepEqual(rule.nums.sort(), [7, 8]);
    assert.deepEqual(doAct('fix-them', {}, { root }).nums.sort(), [7, 8]);
    doAct('fixed', { nums: [7] }, { root });
    assert.deepEqual(buildJobs({ root }).rule.nums, [8]);
  } finally { rmAll(root); }
});

test('an unreadable job.json is an error and no jobs, from the script', () => {
  const root = world();
  try {
    const env = { ...process.env, JOB_SEARCH_ROOT: root };
    const file = join(paths(root).job(3), 'job.json');
    const good = readFileSync(file, 'utf8');
    writeFileSync(file, '{ not json');
    const message = JSON.parse(execFileSync('node', ['scripts/apply/jobs.mjs', 'list'], { env, encoding: 'utf8' }));
    assert.deepEqual(message.jobs, []);
    assert.match(message.error, /job\.json is not valid JSON/);
    writeFileSync(file, good);
    const ok = JSON.parse(execFileSync('node', ['scripts/apply/jobs.mjs', 'list'], { env, encoding: 'utf8' }));
    assert.equal(ok.error, undefined);
    assert.equal(ok.jobs.length, 13);
  } finally { rmAll(root); }
});

test('a robot ask carries the link to its tab on their phone, when the Mac is on a home network', () => {
  const root = world();
  try {
    const on = byNum(buildJobs({ root, now: new Date('2026-10-27T12:00:00Z'), address: '192.168.1.20' }));
    assert.match(on[6].ask.view, /^http:\/\/192\.168\.1\.20:9339\/job\/6\?k=[0-9a-f]{32}$/);
    assert.equal(on[5].ask.view, undefined);
    const off = byNum(buildJobs({ root, now: new Date('2026-10-27T12:00:00Z'), address: null }));
    assert.equal(off[6].ask.view, undefined);
  } finally {
    rmAll(root);
  }
});

test('a daily stamp waits for the store lock, so stamps at once keep each other', async () => {
  const { spawn } = await import('node:child_process');
  const root = makeRoot();
  try {
    const write = new URL('../lib/store/write.mjs', import.meta.url).href;
    const code = `const W = await import(${JSON.stringify(write)}); W.withStore(${JSON.stringify(root)}, () => { console.log('in'); Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 700); return { wrote: false }; });`;
    const child = spawn(process.execPath, ['--input-type=module', '-e', code]);
    await new Promise(done => child.stdout.once('data', done));
    const start = Date.now();
    stampDaily('leave', { root });
    assert.ok(Date.now() - start >= 400, 'the stamp ran while another writer held the lock');
    await new Promise(done => child.on('close', done));
    assert.ok(JSON.parse(readFileSync(join(paths(root).morrow, 'daily.json'), 'utf8')).leave);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
