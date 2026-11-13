// The write command against a fictional store (bin/job.mjs, lib/store/*): numbers, the lock, atomic
// writes, input and hand edits, readers, the view, leaving, dry runs and JSON.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, readFileSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { NOW, cmd, emptyRoot, makeStore } from './fixtures/store.mjs';
import { job } from '../bin/job.mjs';
import { renameWithRetry, writeAtomic } from '../lib/store/atomic.mjs';
import { readJob, writeJob } from '../lib/store/job.mjs';
import { readMemory } from '../lib/store/memory.mjs';
import { readPeople, schoolOf } from '../lib/store/people.mjs';

const BIN = join(dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'job.mjs');
const day = (d) => new Date(`${d}T15:00:00Z`);

// The command as a child process, for the tests that need real concurrency.
function spawnJob(root, argv, env = {}) {
  return new Promise(done => {
    const child = spawn(process.execPath, [BIN, ...argv], { env: { ...process.env, JOB_SEARCH_ROOT: root, JOB_SEARCH_NOW: NOW.toISOString(), ...env } });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', d => { stdout += d; });
    child.stderr.on('data', d => { stderr += d; });
    child.on('close', code => done({ code, stdout: stdout.trim(), stderr: stderr.trim() }));
  });
}

const SUMMARY = '# Report\n\n## Machine Summary\n\n```yaml\ncompany: "Co"\nrole: "Analyst"\nscore: 4\nfinal_decision: "Consider"\n```\n';
let reports = 0;
function reportFile(root, text = SUMMARY) {
  const p = join(root, '..', `r${++reports}.md`);
  writeFileSync(p, text);
  return p;
}

const addArgs = (root, i) => ['add', '--url', `https://co${i}.example/jobs/${i}`, '--company', `Co${i}`, '--role', 'Analyst', '--report', reportFile(root, SUMMARY.replace('company: \"Co\"', `company: \"Co${i}\"`)), '--json'];
const jobFile = (root, n) => join(root, 'data', 'jobs', String(n), 'job.json');
const snapshot = (dir) => {
  if (!existsSync(dir)) return {};
  const out = {};
  for (const name of readdirSync(dir, { recursive: true })) {
    const p = join(dir, name);
    if (statSync(p).isFile()) out[name] = readFileSync(p, 'utf8');
  }
  return out;
};

// Numbers

test('1. add on an empty store gives 1, then 2: plain numbers', async () => {
  const root = emptyRoot();
  const a = JSON.parse((await cmd(root, addArgs(root, 1))).stdout);
  const b = JSON.parse((await cmd(root, addArgs(root, 2))).stdout);
  assert.equal(a.num, 1);
  assert.equal(b.num, 2);
  assert.deepEqual(readdirSync(join(root, 'data', 'jobs')).filter(n => !n.startsWith('.')).sort(), ['1', '2']);
  assert.deepEqual([a.job.score, a.job.decision], [4, 'consider'], 'the score and decision come from the Machine Summary');
});

test('2. twenty adds at once get twenty distinct, contiguous numbers and valid folders', async () => {
  const root = emptyRoot();
  const outs = await Promise.all(Array.from({ length: 20 }, (_, i) => spawnJob(root, addArgs(root, i + 1))));
  for (const o of outs) assert.equal(o.code, 0, o.stderr);
  const nums = outs.map(o => JSON.parse(o.stdout.split('\n').at(-1)).num).sort((a, b) => a - b);
  assert.deepEqual(nums, Array.from({ length: 20 }, (_, i) => i + 1));
  for (const n of nums) assert.equal(readJob(root, n, { verify: true }).num, n);
  assert.equal((await job(['check'], { root })).code, 0);
});

test('3. a number is never given again: not after delete, archive, or memory', async () => {
  const root = await makeStore();
  assert.ok(existsSync(join(root, 'data', 'archive', '4', 'job.json')), '#4 archived by the fixture');
  await cmd(root, ['status', '1', 'discarded']);
  await cmd(root, ['leave', '--work', join(root, '..', 'files', 'work.json')]);
  assert.ok(!existsSync(join(root, 'data', 'jobs', '1')), '#1 deleted');
  assert.ok(readMemory(root).some(m => m.num === 1 && m.outcome === 'discarded'));
  const next = JSON.parse((await cmd(root, addArgs(root, 50))).stdout);
  assert.equal(next.num, 5);
});

test('4. numbers come from the counter, not from folder names', async () => {
  const root = emptyRoot();
  for (const i of [1, 2, 3]) await cmd(root, addArgs(root, i));
  rmSync(join(root, 'data', 'jobs', '3'), { recursive: true });
  const next = JSON.parse((await cmd(root, addArgs(root, 4))).stdout);
  assert.equal(next.num, 4, 'removing the newest folder does not give #3 again');
  assert.equal(readFileSync(join(root, 'data', 'jobs', '.counter'), 'utf8'), '5\n');
});

test('4b. a counter restored behind existing folders never reuses (overwrites) a job number', async () => {
  const root = emptyRoot();
  for (const i of [1, 2, 3]) await cmd(root, addArgs(root, i));
  const before = readFileSync(join(root, 'data', 'jobs', '2', 'job.json'), 'utf8');
  writeFileSync(join(root, 'data', 'jobs', '.counter'), '2\n'); // an older backup's counter
  const next = JSON.parse((await cmd(root, addArgs(root, 4))).stdout);
  assert.equal(next.num, 4, 'one past the highest existing folder');
  assert.equal(readFileSync(join(root, 'data', 'jobs', '2', 'job.json'), 'utf8'), before, '#2 is untouched');
  assert.equal(readFileSync(join(root, 'data', 'jobs', '.counter'), 'utf8'), '5\n');
});

// The lock

test('6. a held lock: the writer waits, then exits 4 with nothing written', async () => {
  const root = await makeStore();
  const lock = join(root, 'data', 'store.lock');
  mkdirSync(lock);
  writeFileSync(join(lock, 'owner.json'), JSON.stringify({ pid: process.pid, started_at: new Date().toISOString() }));
  const before = readFileSync(jobFile(root, 1), 'utf8');
  const started = Date.now();
  const r = await spawnJob(root, ['status', '1', 'discarded', '--json'], { JOB_SEARCH_LOCK_TIMEOUT_MS: '300', JOB_SEARCH_LOCK_MAX_WAIT_MS: '600' });
  assert.equal(r.code, 4);
  assert.ok(Date.now() - started >= 250, 'it waited');
  assert.equal(JSON.parse(r.stdout).code, 'lock-timeout');
  assert.equal(readFileSync(jobFile(root, 1), 'utf8'), before);
});

test("7. a dead owner's lock is taken; a lock just made with no owner is not", async () => {
  const root = await makeStore();
  const lock = join(root, 'data', 'store.lock');
  mkdirSync(lock);
  const dead = await new Promise(done => { const c = spawn(process.execPath, ['-e', '0']); c.on('close', () => done(c.pid)); });
  writeFileSync(join(lock, 'owner.json'), JSON.stringify({ pid: dead, started_at: new Date().toISOString() }));
  const a = await spawnJob(root, ['note', '1', 'after a crash'], { JOB_SEARCH_LOCK_TIMEOUT_MS: '2000' });
  assert.equal(a.code, 0, a.stderr);
  mkdirSync(lock);
  const b = await spawnJob(root, ['note', '1', 'too soon'], { JOB_SEARCH_LOCK_TIMEOUT_MS: '300', JOB_SEARCH_LOCK_MAX_WAIT_MS: '600' });
  assert.equal(b.code, 4);
  rmSync(lock, { recursive: true });
});

test('8. two writers on one job: no change is lost', async () => {
  const root = await makeStore();
  const outs = await Promise.all([
    spawnJob(root, ['status', '1', 'discarded', '--note', 'not a fit']),
    ...Array.from({ length: 8 }, (_, i) => spawnJob(root, ['note', '1', `note ${i}`])),
    spawnJob(root, ['run', '1', '{"pageUrl":"https://acme.example/apply"}']),
  ]);
  for (const o of outs) assert.equal(o.code, 0, o.stderr);
  const j = readJob(root, 1, { verify: true });
  assert.equal(j.status, 'discarded');
  for (let i = 0; i < 8; i++) assert.ok(j.notes.includes(`note ${i}`), `note ${i}`);
  assert.ok(j.notes.includes('not a fit'));
  assert.equal(JSON.parse(readFileSync(join(root, 'data', 'jobs', '1', 'run.json'), 'utf8')).pageUrl, 'https://acme.example/apply');
});

test('8b. job run never writes submitted or pendingSubmit: those are form.mjs\'s', async () => {
  const root = await makeStore();
  for (const patch of ['{"submitted":"x"}', '{"pendingSubmit":{}}']) {
    const out = await job(['run', '1', patch], { root, now: NOW });
    assert.notEqual(out.code, 0, patch);
    assert.match(out.stderr, /form\.mjs writes submitted and pendingSubmit/, patch);
  }
  assert.equal((await job(['run', '1', '{"pageUrl":"https://x"}'], { root, now: NOW })).code, 0);
  assert.equal(JSON.parse(readFileSync(join(root, 'data', 'jobs', '1', 'run.json'), 'utf8')).pageUrl, 'https://x');
});

test('store files are the owner\'s alone: files 0600, new folders 0700', async () => {
  const root = emptyRoot();
  const n = JSON.parse((await cmd(root, addArgs(root, 1))).stdout).num;
  assert.equal(statSync(jobFile(root, n)).mode & 0o777, 0o600);
  assert.equal(statSync(dirname(jobFile(root, n))).mode & 0o777, 0o700);
  const { setAnswer } = await import('../lib/jobs/your-answers.mjs');
  const { doAct } = await import('../lib/jobs/acts.mjs');
  const a = setAnswer('Salary', '95k', { root });
  assert.equal(doAct('answer', { answer: a.id, op: 'set', value: '100k' }, { root }).ok, true);
  assert.equal(statSync(join(root, 'data', 'answers.json')).mode & 0o777, 0o600);
});

test('9. ten people added at once give ten rows', async () => {
  const root = await makeStore();
  const before = readPeople(root).length;
  const outs = await Promise.all(Array.from({ length: 10 }, (_, i) => spawnJob(root, ['person', 'add', '2', '--name', `Person ${i}`, '--company', 'Beta'])));
  for (const o of outs) assert.equal(o.code, 0, o.stderr);
  assert.equal(readPeople(root).length, before + 10);
});

// Atomic writes

test('10. a failure between the temp write and the rename leaves the old file and no temp', async () => {
  const root = await makeStore();
  const file = jobFile(root, 1);
  const before = readFileSync(file, 'utf8');
  assert.throws(() => writeAtomic(file, 'half', { rename: () => { throw Object.assign(new Error('disk gone'), { code: 'EIO' }); } }), /disk gone/);
  assert.equal(readFileSync(file, 'utf8'), before);
  assert.deepEqual(readdirSync(dirname(file)).filter(n => n.endsWith('.tmp')), []);
});

test('11. an add that crashed before job.json is invisible to readers and reported by check', async () => {
  const root = await makeStore();
  mkdirSync(join(root, 'data', 'jobs', '9'));
  writeFileSync(join(root, 'data', 'jobs', '9', 'report.md'), '# half');
  const list = JSON.parse((await cmd(root, ['list', '--json'])).stdout);
  assert.ok(!list.jobs.some(j => j.num === 9));
  const c = await job(['check', '--json'], { root });
  assert.equal(c.code, 1);
  assert.ok(JSON.parse(c.stdout).problems.some(p => p.includes("data/jobs/9: no job.json")));
});

test('12. a rename that meets EBUSY or EPERM is tried again; other errors are not', () => {
  const root = emptyRoot();
  mkdirSync(root, { recursive: true });
  const from = join(root, 'a');
  writeFileSync(from, 'x');
  let tries = 0;
  renameWithRetry(from, join(root, 'b'), (a, b) => { if (++tries <= 2) throw Object.assign(new Error('busy'), { code: tries === 1 ? 'EBUSY' : 'EPERM' }); renameSync(a, b); });
  assert.equal(tries, 3);
  assert.equal(readFileSync(join(root, 'b'), 'utf8'), 'x');
  tries = 0;
  assert.throws(() => renameWithRetry(join(root, 'b'), join(root, 'c'), () => { tries++; throw Object.assign(new Error('bad'), { code: 'EINVAL' }); }), /bad/);
  assert.equal(tries, 1);
});

// Input and hand edits

test('13. bad input is refused with a reason, and nothing is written', async () => {
  const root = await makeStore();
  const before = snapshot(join(root, 'data'));
  const cases = [
    [['status', '1', 'interview'], /status must be one of evaluated, discarded, applied/],
    [['add', '--url', 'https://x.example/1', '--company', 'X', '--role', 'Y', '--report', reportFile(root), '--found', '2026-13-40'], /found: a date/],
    [['add', '--company', 'X', '--role', 'Y', '--report', reportFile(root)], /add needs --url/],
    [['add', '--url', 'not a url', '--company', 'X', '--role', 'Y', '--report', reportFile(root)], /url: an http\(s\) address/],
    [['add', '--url', 'https://x.example/2', '--company', 'X', '--role', 'Y', '--report', reportFile(root), '--score', 'high'], /score: a number/],
    [['status', '1', 'applied', '--date', 'yesterday'], /--date must be YYYY-MM-DD/],
    [['person', 'add', '1', '--name', 'Z', '--company', 'Acme', '--kind', 'friend'], /kind: one of/],
    [['status', '99', 'applied'], /no job #99/],
    [['add', '--url', 'https://x.example/3', '--company', 'X', '--role', 'Y', '--report', reportFile(root, '# Report\n\nScore 4.\n')], /no ## Machine Summary/],
    [['add', '--url', 'https://x.example/4', '--company', 'X', '--role', 'Y', '--report', reportFile(root, '## Machine Summary\n\n```yaml\ncompany: X\nscore: 7\nfinal_decision: Maybe\n```\n')],
      /role: missing; score: a number from 0 to 5; final_decision: Apply, Consider, Research first or Skip/],
    [['add', '--url', 'https://x.example/5', '--company', 'X', '--role', 'Y', '--report', reportFile(root), '--score', '4.5'], /--score 4.5, but the Machine Summary says 4/],
    [['add', '--url', 'https://x.example/6', '--company', 'X', '--role', 'Y', '--report', reportFile(root), '--decision', 'skip'], /--decision skip, but the Machine Summary says consider/],
  ];
  for (const [argv, why] of cases) {
    const r = await job(argv, { root, now: NOW });
    assert.notEqual(r.code, 0, argv.join(' '));
    assert.match(r.stderr, why);
  }
  assert.throws(() => writeJob(root, { ...readJob(root, 1), salary: 1 }), /salary: unknown field/);
  assert.deepEqual(snapshot(join(root, 'data')), before);
});

test('14. history only grows; a repeat writes nothing at all', async () => {
  const root = await makeStore();
  await cmd(root, ['status', '1', 'applied', '--date', '2026-11-01'], { now: day('2026-11-01') });
  const first = readJob(root, 1);
  assert.deepEqual(first.history.map(e => [e.from, e.to, e.by]), [[null, 'evaluated', 'job add'], ['evaluated', 'applied', 'job status']]);
  assert.ok(first.history.every(e => e.at));
  const bytes = readFileSync(jobFile(root, 1), 'utf8');
  const stamp = statSync(join(root, 'data', 'jobs', '.changed')).mtimeMs;
  const again = JSON.parse((await cmd(root, ['status', '1', 'applied', '--json'], { now: day('2026-11-02') })).stdout);
  assert.equal(again.changed, false);
  assert.equal(readFileSync(jobFile(root, 1), 'utf8'), bytes);
  assert.equal(statSync(join(root, 'data', 'jobs', '.changed')).mtimeMs, stamp);
  await cmd(root, ['status', '1', 'discarded'], { now: day('2026-11-02') });
  assert.deepEqual(readJob(root, 1).history.slice(0, 2), first.history);
});

test('15. a hand-edited job.json is refused on the next write and listed by check', async () => {
  const root = await makeStore();
  const file = jobFile(root, 1);
  writeFileSync(file, readFileSync(file, 'utf8').replace('"Acme"', '"Acme Corp"'));
  const r = await job(['note', '1', 'hello'], { root, now: NOW });
  assert.equal(r.code, 1);
  assert.match(r.stderr, /data\/jobs\/1\/job\.json was edited by hand/);
  assert.ok(readFileSync(file, 'utf8').includes('"Acme Corp"') && !readFileSync(file, 'utf8').includes('hello'));
  const c = JSON.parse((await job(['check', '--json'], { root })).stdout);
  assert.ok(c.problems.includes('data/jobs/1/job.json: edited by hand (hash doesn\'t match)'));
});

test('16. a file the store does not own is reported, not deleted', async () => {
  const root = await makeStore();
  writeFileSync(join(root, 'data', 'jobs', '2', 'notes.txt'), 'mine');
  const c = JSON.parse((await job(['check', '--json'], { root })).stdout);
  // Writing outside the command can also legitimately make .changed stale.
  // The unknown-file assertion must not depend on sub-millisecond timing.
  assert.ok(c.problems.includes('data/jobs/2/notes.txt: not a file the store owns'));
  assert.equal(readFileSync(join(root, 'data', 'jobs', '2', 'notes.txt'), 'utf8'), 'mine');
});

test('17. readers work on a store they cannot write', async () => {
  const root = await makeStore();
  const lock = (mode) => { for (const name of ['', ...readdirSync(root, { recursive: true })]) chmodSync(join(root, name), statSync(join(root, name)).isDirectory() ? mode | 0o111 : mode); };
  lock(0o444);
  try {
    for (const argv of [['list', '--json'], ['show', '3', '--json'], ['seen', 'https://eps.example/jobs/5', '--json'], ['check', '--json'], ['epoch', '--json']]) {
      const r = await job(argv, { root, now: NOW });
      assert.equal(r.code, 0, `${argv[0]}: ${r.stderr}`);
    }
  } finally {
    lock(0o644);
  }
});

test('18. the view regenerates byte for byte; a hand edit to it is overwritten and reported', async () => {
  const root = await makeStore();
  await cmd(root, ['view']);
  const view = join(root, 'data', 'applications.md');
  const first = readFileSync(view, 'utf8');
  assert.ok(first.includes('| # | Date | Company | Via | Role | Score | Status | PDF | Report | Notes | URL |'));
  assert.ok(first.includes('| 3 | 2026-10-20 | Gamma | — | Data Engineer | 3.6/5 | Applied | ❌ | [3](jobs/3/report.md) |'));
  const again = JSON.parse((await cmd(root, ['view', '--json'])).stdout);
  assert.deepEqual([again.changed, again.handEdited], [false, false]);
  assert.equal(readFileSync(view, 'utf8'), first);
  writeFileSync(view, first.replace('Gamma', 'Gamma Inc'));
  const fixed = JSON.parse((await cmd(root, ['view', '--json'])).stdout);
  assert.deepEqual([fixed.changed, fixed.handEdited], [true, true]);
  assert.equal(readFileSync(view, 'utf8'), first);
  await cmd(root, ['note', '1', 'new note']);
  const moved = JSON.parse((await cmd(root, ['view', '--json'])).stdout);
  assert.deepEqual([moved.changed, moved.handEdited], [true, false], 'a change in the data is not a hand edit');
});

test('19. leaving: 45 days applied, 20 days found, discarded at once; open, in work, granted and pending stay', async () => {
  const root = emptyRoot();
  const add = async (i, found) => JSON.parse((await cmd(root, [...addArgs(root, i), '--found', found], { now: day(found) })).stdout).num;
  const n = {
    applied46: await add(1, '2026-09-01'), applied45: await add(2, '2026-09-01'), openOnBoard: await add(3, '2026-08-01'),
    found21: await add(4, '2026-10-12'), found20: await add(5, '2026-10-13'), discarded: await add(6, '2026-11-01'),
    inWork: await add(7, '2026-10-01'), granted: await add(8, '2026-10-01'), pending: await add(9, '2026-10-01'),
  };
  await cmd(root, ['status', String(n.applied46), 'applied', '--date', '2026-09-17']);
  await cmd(root, ['status', String(n.applied45), 'applied', '--date', '2026-09-18']);
  await cmd(root, ['status', String(n.openOnBoard), 'applied', '--date', '2026-08-02']);
  await cmd(root, ['status', String(n.discarded), 'discarded']);
  await cmd(root, ['person', 'add', String(n.discarded), '--name', 'Lee Link', '--company', 'Co6']);
  writeFileSync(join(root, 'data', 'jobs', String(n.granted), 'grant.json'), '{}');
  // pendingSubmit is form.mjs's to write (job run refuses it): put it in run.json as form.mjs does.
  writeFileSync(join(root, 'data', 'jobs', String(n.pending), 'run.json'), JSON.stringify({ pendingSubmit: { at: '2026-11-02T14:00:00Z' } }, null, 2) + '\n');
  mkdirSync(join(root, 'data', 'duet', 'tracking'), { recursive: true });
  writeFileSync(join(root, 'data', 'duet', 'tracking', 'board.md'), `| number | stage |\n|---|---|\n| ${n.openOnBoard} | interviewing |\n`);
  const work = join(root, '..', 'work.json');
  writeFileSync(work, JSON.stringify({ [n.inWork]: { state: 'filling' } }));

  const dry = JSON.parse((await cmd(root, ['leave', '--work', work, '--dry-run', '--json'])).stdout);
  assert.ok(existsSync(join(root, 'data', 'jobs', String(n.applied46))), 'a dry run moves nothing');
  const act = Object.fromEntries(dry.plan.map(s => [s.num, s.action]));
  assert.deepEqual(act, { [n.applied46]: 'archived', [n.openOnBoard]: 'kept', [n.found21]: 'deleted', [n.discarded]: 'deleted', [n.inWork]: 'kept', [n.granted]: 'kept', [n.pending]: 'kept' });

  await cmd(root, ['leave', '--work', work]);
  assert.ok(existsSync(join(root, 'data', 'archive', String(n.applied46), 'job.json')));
  assert.ok(!existsSync(join(root, 'data', 'jobs', String(n.applied46))));
  for (const k of ['found21', 'discarded']) assert.ok(!existsSync(join(root, 'data', 'jobs', String(n[k]))) && !existsSync(join(root, 'data', 'archive', String(n[k]))), k);
  for (const k of ['applied45', 'openOnBoard', 'found20', 'inWork', 'granted', 'pending']) assert.ok(existsSync(join(root, 'data', 'jobs', String(n[k]), 'job.json')), k);
  const lines = readMemory(root);
  assert.deepEqual(lines.map(l => [l.num, l.outcome]), [[n.applied46, 'applied'], [n.found21, 'stale'], [n.discarded, 'discarded']]);
  assert.equal(JSON.parse((await cmd(root, ['seen', 'https://co4.example/jobs/4', '--json'])).stdout).known.where, 'memory');
  assert.equal((await job(addArgs(root, 4), { root, now: NOW })).code, 3, 'a hunt can not add it again');
  assert.equal((await job(['check'], { root })).code, 0, "a person keeps the link to a job that left with its memory line");
  await cmd(root, ['person', 'add', String(n.found20), '--name', 'Max Lost', '--company', 'Co5']);
  rmSync(join(root, 'data', 'jobs', String(n.found20)), { recursive: true });
  const lost = JSON.parse((await job(['check', '--json'], { root })).stdout);
  assert.ok(lost.problems.some(l => l.includes(`Max Lost points at #${n.found20}, which no folder or memory line holds`)), 'a job gone without a trace is still a dangling link');
});

test('20. --dry-run writes nothing; --json is one document on the last line, failures too', async () => {
  const root = await makeStore();
  const before = snapshot(join(root, 'data'));
  const dry = await cmd(root, [...addArgs(root, 70), '--dry-run']);
  assert.equal(JSON.parse(dry.stdout.split('\n').at(-1)).num, 5);
  await cmd(root, ['status', '1', 'applied', '--dry-run']);
  await cmd(root, ['note', '1', 'x', '--dry-run']);
  await cmd(root, ['person', 'add', '1', '--name', 'New Person', '--company', 'Acme', '--dry-run']);
  await cmd(root, ['epoch', '--bump', '--dry-run']);
  assert.deepEqual(snapshot(join(root, 'data')), before);
  const fail = await job(['status', '1', 'nope', '--json'], { root, now: NOW });
  const doc = JSON.parse(fail.stdout.split('\n').at(-1));
  assert.deepEqual([doc.ok, doc.code], [false, 'invalid']);
  const known = await job(['add', '--url', 'https://acme.example/jobs/1?utm_source=x', '--company', 'Other', '--role', 'Other', '--report', reportFile(root), '--json'], { root, now: NOW });
  assert.equal(known.code, 3);
  assert.deepEqual(JSON.parse(known.stdout).known, { where: 'jobs', num: 1, status: 'evaluated' });
});

test('person add: a "-" link is no link, and a re-find keeps an alum', async () => {
  const root = await makeStore();
  await cmd(root, ['person', 'add', '1', '--name', 'Dee Nolink', '--company', 'Acme', '--linkedin', '-', '--owu', 'yes']);
  await cmd(root, ['person', 'add', '2', '--name', 'Eli Nolink', '--company', 'Beta', '--linkedin', '-']);
  await cmd(root, ['person', 'add', '2', '--name', 'Dee Nolink', '--company', 'Acme', '--owu', 'no']);
  const by = Object.fromEntries(readPeople(root).map(p => [p.name, [p.jobs, p.owu, p.linkedin]]));
  assert.deepEqual(by['Dee Nolink'], [[1, 2], 'yes', '']);
  assert.deepEqual(by['Eli Nolink'], [[2], '', '']);
});

test('person add: a find with a link fills the same name and company with none; another link is another person', async () => {
  const root = await makeStore();
  await cmd(root, ['person', 'add', '1', '--name', 'Fay Later', '--company', 'Acme', '--owu', 'yes']);
  await cmd(root, ['person', 'add', '2', '--name', 'Fay Later', '--company', 'ACME', '--linkedin', 'https://www.linkedin.com/in/fay-later']);
  await cmd(root, ['person', 'add', '3', '--name', 'Fay Later', '--company', 'Acme', '--linkedin', 'https://www.linkedin.com/in/fay-later-2']);
  const fays = readPeople(root).filter(p => p.name === 'Fay Later').map(p => [p.jobs, p.owu, p.linkedin]);
  assert.deepEqual(fays, [[[1, 2], 'yes', 'https://www.linkedin.com/in/fay-later'], [[3], '', 'https://www.linkedin.com/in/fay-later-2']]);
});

test('person check: records what was seen and the day; owu may clear; unknown, unclear or several refuse', async () => {
  const root = await makeStore();
  await cmd(root, ['person', 'add', '1', '--name', 'Cy Check', '--company', 'Acme', '--owu', 'yes', '--note', 'source: alumni page']);
  const out = await cmd(root, ['person', 'check', '--name', 'cy check', '--company', 'ACME', '--as', 'current', '--owu', 'no', '--email', 'cy@acme.example', '--note', 'profile: Acme since 2024, no Elmridge']);
  assert.match(out.stdout, /Cy Check \(Acme\): current on \d{4}-\d{2}-\d{2}/);
  const cy = readPeople(root).find(p => p.name === 'Cy Check');
  assert.deepEqual([cy.check, cy.checked, cy.owu, cy.email, cy.jobs], ['current', NOW.toLocaleDateString('en-CA'), 'no', 'cy@acme.example', [1]]);
  assert.equal(cy.note, 'source: alumni page; profile: Acme since 2024, no Elmridge');
  const no = async (argv, code, words) => { const r = await job(argv, { root, now: NOW }); assert.equal(r.code, code, r.stderr); assert.match(r.stderr, words); };
  await no(['person', 'check', '--name', 'Nobody', '--company', 'Acme', '--as', 'current'], 2, /not in people\.tsv/);
  await no(['person', 'check', '--name', 'Cy Check', '--company', 'Acme', '--as', 'gone'], 1, /current, left, unsure/);
  await no(['person', 'check', '--company', 'Acme', '--as', 'left'], 1, /needs --name/);
  await no(['person', 'check', '--name', 'Cy Check', '--as', 'left'], 1, /needs --name and --company/);
});

test('person check: a school mark is confirmed only by a check that read Education', async () => {
  const root = await makeStore();
  const today = NOW.toLocaleDateString('en-CA');
  await cmd(root, ['person', 'add', '1', '--name', 'Al Hidden', '--company', 'Acme', '--owu', 'yes']);
  await cmd(root, ['person', 'add', '1', '--name', 'Bo Shown', '--company', 'Acme', '--owu', 'yes']);
  await cmd(root, ['person', 'check', '--name', 'Al Hidden', '--company', 'Acme', '--as', 'current']);
  await cmd(root, ['person', 'check', '--name', 'Bo Shown', '--company', 'Acme', '--as', 'current', '--owu', 'yes']);
  const by = Object.fromEntries(readPeople(root).map(p => [p.name, p]));
  assert.deepEqual([by['Al Hidden'].owu, by['Al Hidden'].owuSeen, schoolOf(by['Al Hidden'], 'Elmridge')], ['yes', '', 'Elmridge?']);
  assert.deepEqual([by['Bo Shown'].owuSeen, schoolOf(by['Bo Shown'], 'Elmridge')], [today, `Elmridge seen ${today}`]);
  // A later check that can't see Education keeps the earlier sighting.
  await cmd(root, ['person', 'check', '--name', 'Bo Shown', '--company', 'Acme', '--as', 'current']);
  assert.equal(readPeople(root).find(p => p.name === 'Bo Shown').owuSeen, today);
});

test('person add: --checked with --owu reads Education; a find that flips a checked no makes it unconfirmed', async () => {
  const root = await makeStore();
  await cmd(root, ['person', 'add', '1', '--name', 'Cal Fresh', '--company', 'Acme', '--owu', 'yes', '--checked']);
  await cmd(root, ['person', 'add', '1', '--name', 'Dot Flip', '--company', 'Acme']);
  await cmd(root, ['person', 'check', '--name', 'Dot Flip', '--company', 'Acme', '--as', 'current', '--owu', 'no']);
  await cmd(root, ['person', 'add', '2', '--name', 'Dot Flip', '--company', 'Acme', '--owu', 'yes']);
  const by = Object.fromEntries(readPeople(root).map(p => [p.name, p]));
  assert.equal(schoolOf(by['Cal Fresh'], 'Elmridge'), `Elmridge seen ${NOW.toLocaleDateString('en-CA')}`);
  assert.deepEqual([by['Dot Flip'].owu, by['Dot Flip'].owuSeen, schoolOf(by['Dot Flip'], 'Elmridge')], ['yes', '', 'Elmridge?']);
});

test('person set: changes and clears fields; an owu changed by hand is unconfirmed; a twin or a bad field refuses', async () => {
  const root = await makeStore();
  await cmd(root, ['person', 'add', '1', '--name', 'Bree Paper', '--company', 'Anduril', '--owu', 'yes', '--title', 'Engineer']);
  await cmd(root, ['person', 'check', '--name', 'Bree Paper', '--company', 'Anduril', '--as', 'current', '--owu', 'yes']);
  const out = await cmd(root, ['person', 'set', 'Bree Paper @ Anduril', '--title', 'Software Engineer', '--clear', 'owu']);
  assert.match(out.stdout, /Bree Paper @ Anduril: set title; cleared owu/);
  const bree = readPeople(root).find(p => p.name === 'Bree Paper');
  assert.deepEqual([bree.title, bree.owu, bree.owuSeen, bree.check, bree.jobs], ['Software Engineer', '', '', 'current', [1]]);
  await cmd(root, ['person', 'add', '2', '--name', 'Quinn Agency', '--company', '?']);
  await cmd(root, ['person', 'set', 'Quinn Agency @ ?', '--company', 'Eliassen Group']);
  assert.equal(readPeople(root).find(p => p.name === 'Quinn Agency').company, 'Eliassen Group');
  await cmd(root, ['person', 'add', '1', '--name', 'Twin Two', '--company', 'Acme']);
  await cmd(root, ['person', 'add', '2', '--name', 'Twin Two', '--company', 'Beta']);
  const no = async (argv, code, words) => { const r = await job(argv, { root, now: NOW }); assert.equal(r.code, code, r.stderr); assert.match(r.stderr, words); };
  await no(['person', 'set', 'Twin Two @ Beta', '--company', 'Acme'], 1, /merge them instead/);
  await no(['person', 'set', 'Twin Two @ Beta', '--clear', 'name'], 1, /--clear takes/);
  await no(['person', 'set', 'Twin Two @ Beta', '--email', 'nope'], 1, /email: not an address/);
  await no(['person', 'set', 'Nobody @ Beta', '--title', 'X'], 2, /not in people\.tsv/);
  await no(['person', 'set', 'Twin Two', '--title', 'X'], 1, /Name @ Company/);
  await no(['person', 'set', 'Twin Two @ Beta'], 1, /nothing to change/);
});

test('person merge: jobs joined, empty fields filled, the read school and the later check win; remove takes one off', async () => {
  const root = await makeStore();
  await cmd(root, ['person', 'add', '1', '--name', 'Mo Dup', '--company', 'Acme', '--owu', 'yes', '--note', 'source: old list']);
  await cmd(root, ['person', 'add', '2', '--name', 'Mo Dup', '--company', 'Acme Corp', '--linkedin', 'https://www.linkedin.com/in/mo-dup', '--email', 'mo@acme.example']);
  await cmd(root, ['person', 'check', '--linkedin', 'https://www.linkedin.com/in/mo-dup', '--as', 'current', '--owu', 'no']);
  const out = await cmd(root, ['person', 'merge', 'Mo Dup @ Acme', 'https://www.linkedin.com/in/mo-dup']);
  assert.match(out.stdout, /merged into Mo Dup @ Acme, for #1, #2/);
  const mos = readPeople(root).filter(p => p.name === 'Mo Dup');
  assert.equal(mos.length, 1);
  const [mo] = mos;
  assert.deepEqual([mo.jobs, mo.linkedin, mo.email, mo.owu, mo.owuSeen, mo.check, mo.note],
    [[1, 2], 'https://www.linkedin.com/in/mo-dup', 'mo@acme.example', 'no', NOW.toLocaleDateString('en-CA'), 'current', 'source: old list']);
  await cmd(root, ['person', 'remove', 'https://linkedin.com/in/mo-dup/']);
  assert.equal(readPeople(root).filter(p => p.name === 'Mo Dup').length, 0);
  const r = await job(['person', 'merge', 'Mo Dup @ Acme', 'Mo Dup @ Acme'], { root, now: NOW });
  assert.equal(r.code, 2, r.stderr);
});

test('person add --no-job: kept by company with no job; a later find for a job joins the same row', async () => {
  const root = await makeStore();
  const out = await cmd(root, ['person', 'add', '--no-job', '--name', 'Al Umni', '--company', 'Eaton', '--owu', 'yes']);
  assert.match(out.stdout, /Al Umni: added at Eaton, no job/);
  assert.deepEqual(readPeople(root).find(p => p.name === 'Al Umni').jobs, []);
  await cmd(root, ['person', 'add', '3', '--name', 'Al Umni', '--company', 'Eaton']);
  assert.deepEqual(readPeople(root).filter(p => p.name === 'Al Umni').map(p => p.jobs), [[3]]);
  assert.equal((await job(['check'], { root })).stdout, 'the store is sound');
  const r = await job(['person', 'add', '3', '--no-job', '--name', 'X', '--company', 'Y'], { root, now: NOW });
  assert.equal(r.code, 1, r.stderr);
});

test('person check: a page found for someone with none on file is matched by name and company, and kept', async () => {
  const root = await makeStore();
  await cmd(root, ['person', 'add', '1', '--name', 'Hal Page', '--company', 'Acme']);
  await cmd(root, ['person', 'check', '--name', 'Hal Page', '--company', 'Acme', '--linkedin', 'https://www.linkedin.com/in/hal-page', '--as', 'current']);
  await cmd(root, ['person', 'check', '--linkedin', 'https://linkedin.com/in/hal-page/', '--as', 'left']);
  const hals = readPeople(root).filter(p => p.name === 'Hal Page').map(p => [p.linkedin, p.check]);
  assert.deepEqual(hals, [['https://www.linkedin.com/in/hal-page', 'left']]);
});

test('person add --checked: found on a page that shows them there now, so current today', async () => {
  const root = await makeStore();
  await cmd(root, ['person', 'add', '2', '--name', 'Di Fresh', '--company', 'Beta', '--checked']);
  await cmd(root, ['person', 'add', '2', '--name', 'Ed Plain', '--company', 'Beta']);
  const by = Object.fromEntries(readPeople(root).map(p => [p.name, [p.check, p.checked]]));
  assert.deepEqual(by['Di Fresh'], ['current', NOW.toLocaleDateString('en-CA')]);
  assert.deepEqual(by['Ed Plain'], ['', '']);
});

test('the fixture store is sound, and its people merged by LinkedIn', async () => {
  const root = await makeStore();
  assert.equal((await job(['check'], { root })).stdout, 'the store is sound');
  const people = readPeople(root);
  assert.equal(people.length, 3);
  assert.deepEqual(people.find(p => p.name === 'Ada Example').jobs, [1, 3]);
  assert.equal(people.find(p => p.name === 'Bo Sample').email, 'bo@gamma.example');
  assert.equal(readMemory(root).filter(m => m.num === null).length, 3);
});

test('epoch: 1 until bumped, then 2', async () => {
  const root = await makeStore();
  assert.equal(JSON.parse((await cmd(root, ['epoch', '--json'])).stdout).epoch, 1);
  assert.equal(JSON.parse((await cmd(root, ['epoch', '--bump', '--json'])).stdout).epoch, 2);
  assert.equal(JSON.parse((await cmd(root, ['list', '--json'])).stdout).epoch, 2);
});
