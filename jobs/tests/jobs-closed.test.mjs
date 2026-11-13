// lib/jobs/closed.mjs: the daily closed check, offline (a fake board
// and a fake page reader; nothing here touches the network).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import * as C from '../lib/jobs/closed.mjs';
import { readJob } from '../lib/store/job.mjs';
import { makeRoot } from './fixtures/jobs-env.mjs';

const rmAll = (root) => rmSync(root, { recursive: true, force: true });

const GH = 'https://boards.greenhouse.io/acme/jobs/4455667';
const none = async () => null;

test('a board that says gone closes the job, in its own name', async () => {
  const gone = async () => ({ result: 'expired', code: 'greenhouse_api_gone', reason: 'x' });
  assert.deepEqual(await C.checkPosting(GH, { apiCheck: gone, fetchPage: none }), { state: 'closed', why: "Greenhouse says it's closed" });
  const lever = async () => ({ result: 'expired', code: 'lever_api_gone' });
  assert.equal((await C.checkPosting('https://jobs.lever.co/a/1', { apiCheck: lever })).why, "Lever says it's closed");
  const live = async () => ({ result: 'active', code: 'greenhouse_api_ok' });
  assert.deepEqual(await C.checkPosting(GH, { apiCheck: live, fetchPage: none }), { state: 'open' });
});

test('a page gone, or one that sends you to the careers page, is closed', async () => {
  assert.equal((await C.checkPosting('https://acme.com/careers/job/881122', { apiCheck: none, fetchPage: async () => ({ status: 404, finalUrl: '', text: '' }) })).why, 'Page gone');
  const moved = async () => ({ status: 200, finalUrl: 'https://acme.com/careers', text: 'Open roles '.repeat(80) });
  assert.equal((await C.checkPosting('https://acme.com/careers/job/881122', { apiCheck: none, fetchPage: moved })).why, 'Goes to the careers page');
  const says = async () => ({ status: 200, finalUrl: 'https://acme.com/careers/job/881122', text: 'This job is no longer available. '.repeat(10) });
  assert.equal((await C.checkPosting('https://acme.com/careers/job/881122', { apiCheck: none, fetchPage: says })).state, 'closed');
});

test('a board with its own API, that the API could not settle, is not closed by a redirect alone (Workday, October 31)', async () => {
  const wd = 'https://hooli.wd1.myworkdayjobs.com/careers/job/Denver/Developer_R00-0004-1';
  const away = async () => ({ status: 200, finalUrl: 'https://hooli.wd1.myworkdayjobs.com/careers', text: 'Open roles '.repeat(80) });
  assert.deepEqual(await C.checkPosting(wd, { apiCheck: none, fetchPage: away }), { state: 'unread' });
  const gone = async () => ({ result: 'expired', code: 'workday_board_gone' });
  assert.equal((await C.checkPosting(wd, { apiCheck: gone, fetchPage: away })).state, 'closed');
});

test('a page it can\'t read stays unread, never closed', async () => {
  const cases = [
    async () => { throw new Error('offline'); },
    async () => ({ status: 403, finalUrl: '', text: 'Just a moment' }),
    async () => ({ status: 429, finalUrl: '', text: '' }),
    async () => ({ status: 503, finalUrl: '', text: '' }),
    async () => ({ status: 200, finalUrl: 'https://acme.com/careers/job/881122', text: 'x' }),
    async () => null,
  ];
  for (const fetchPage of cases) assert.equal((await C.checkPosting('https://acme.com/careers/job/881122', { apiCheck: none, fetchPage })).state, 'unread');
  assert.equal((await C.checkPosting('', { apiCheck: none })).state, 'unread');
  assert.equal((await C.checkPosting('ftp://x', { apiCheck: none })).state, 'unread');
  const boom = async () => { throw new Error('api down'); };
  assert.equal((await C.checkPosting(GH, { apiCheck: boom, fetchPage: async () => ({ status: 500 }) })).state, 'unread');
});

test('the run keeps what it found; a put-back job is never closed again; an unread page changes nothing', async () => {
  const root = makeRoot();
  try {
    const gone = async () => ({ result: 'expired', code: 'greenhouse_api_gone' });
    const jobs = [{ num: 1, url: GH }, { num: 2, url: 'https://acme.com/careers/job/9988' }];
    const unread = async () => { throw new Error('offline'); };
    let r = await C.runClosedCheck(jobs, { root, apiCheck: gone, fetchPage: unread, now: '2026-10-27T05:00:00Z' });
    assert.deepEqual(r, { closed: 2, open: 0, unread: 0, skipped: 0 });
    const closed = C.readClosed(root);
    assert.equal(C.closedWhy(closed, 1), "Greenhouse says it's closed");
    assert.deepEqual([readJob(root, 1).closed.state, readJob(root, 1).closed.why], ['closed', "Greenhouse says it's closed"]);
    // Put back: never closed again.
    C.markPutBack(1, { root, now: '2026-10-27T06:00:00Z' });
    assert.equal(C.closedWhy(C.readClosed(root), 1), null);
    r = await C.runClosedCheck(jobs, { root, apiCheck: gone, fetchPage: unread, now: '2026-10-28T05:00:00Z' });
    assert.equal(r.skipped, 1);
    assert.equal(C.closedWhy(C.readClosed(root), 1), null);
    // Job 2 stays closed through a run that can't read it.
    r = await C.runClosedCheck([jobs[1]], { root, apiCheck: none, fetchPage: unread, now: '2026-10-29T05:00:00Z' });
    assert.equal(r.unread, 1);
    assert.equal(C.closedWhy(C.readClosed(root), 2), "Greenhouse says it's closed");
    // A job never seen closed stays new when unread.
    await C.runClosedCheck([{ num: 3, url: 'https://acme.com/x/y' }], { root, apiCheck: none, fetchPage: unread });
    assert.equal(C.closedWhy(C.readClosed(root), 3), null);
    assert.equal(C.checkDue(root, Date.now()), false);
    assert.equal(C.checkDue(root, Date.now() + 25 * 3600 * 1000), true);
  } finally { rmAll(root); }
});

test('closed-check.mjs: New jobs are checked, a page it can\'t read stays in New, the rest is untouched', async () => {
  const { main, candidates } = await import('../scripts/apply/closed-check.mjs');
  const { buildJobs } = await import('../lib/jobs/list.mjs');
  const root = makeRoot();
  try {
    const nums = candidates(root).map(c => c.num);
    assert.ok(nums.includes(1) && nums.includes(2));
    assert.ok(!nums.includes(10), 'an applied job is not checked');
    const apiCheck = async (url) => (url.includes('/alpha/') ? { result: 'expired', code: 'greenhouse_api_gone' } : null);
    const fetcher = async () => { throw new Error('offline'); };
    const r = await main({ root, apiCheck, fetcher, pause: async () => {} });
    assert.equal(r.closed, 1);
    assert.equal(r.unread, r.checked - 1);
    const state = Object.fromEntries(buildJobs({ root }).jobs.map(j => [j.num, j.state]));
    assert.equal(state[1], 'closed');
    assert.equal(state[2], 'account', 'unread stays where it was');
    assert.equal(state[10], 'sent');
  } finally { rmAll(root); }
});

test('a page the plain fetch could not read is drawn in a browser, within the budget (October 29: 58 unread)', async () => {
  const C = await import('../lib/jobs/closed.mjs');
  const root = makeRoot();
  try {
    const none = async () => null;
    const unread = async () => { throw new Error('offline'); };
    const seen = [];
    const render = async (url) => { seen.push(url); return url.includes('gone') ? { state: 'closed', why: "The page says it's closed" } : { state: 'open' }; };
    const jobs = [{ num: 1, url: 'https://acme.icims.com/jobs/1/gone' }, { num: 2, url: 'https://acme.icims.com/jobs/2/live' }];
    const r = await C.runClosedCheck(jobs, { root, apiCheck: none, fetchPage: unread, render });
    assert.deepEqual([r.closed, r.open, r.unread, r.rendered], [1, 1, 0, 2]);
    assert.equal(C.closedWhy(C.readClosed(root), 1), "The page says it's closed");
    // Past the budget the rest stay unread, and a render that fails reads as unread.
    let t = 0;
    const late = await C.runClosedCheck([{ num: 3, url: 'https://acme.icims.com/jobs/3/live' }], { root, apiCheck: none, fetchPage: unread, render, budgetMs: 10, clock: () => (t += 20) });
    assert.deepEqual([late.unread, late.rendered], [1, 0]);
    const broken = await C.runClosedCheck([{ num: 4, url: 'https://acme.icims.com/jobs/4/x' }], { root, apiCheck: none, fetchPage: unread, render: async () => { throw new Error('boom'); } });
    assert.equal(broken.unread, 1);
    assert.equal(seen.length, 2);
  } finally { rmAll(root); }
});

test('Workday: a posting the job API refuses (403) is settled by the board search (AAA #2031)', async () => {
  const { checkLivenessViaApi } = await import('../lib/hunt/liveness-api.mjs');
  const real = globalThis.fetch;
  const calls = [];
  const board = (paths) => async (url, opts = {}) => {
    calls.push(`${opts.method || 'GET'} ${url}${opts.body ? ` ${opts.body}` : ''}`);
    if (!opts.method || opts.method === 'GET') return new Response('', { status: 403 });
    return new Response(JSON.stringify({ total: paths.length, jobPostings: paths.map(externalPath => ({ externalPath })) }), { status: 200 });
  };
  const url = 'https://hooli.wd1.myworkdayjobs.com/careers/job/Denver/Developer_R00-0004-1';
  try {
    globalThis.fetch = board([]);
    assert.equal((await checkLivenessViaApi(url)).result, 'expired');
    assert.ok(calls[1].startsWith('POST https://hooli.wd1.myworkdayjobs.com/wday/cxs/hooli/careers/jobs') && calls[1].includes('"searchText":"R00-0004"'), calls[1]);
    globalThis.fetch = board(['/job/Denver/Developer_R00-0004-1']);
    assert.equal((await checkLivenessViaApi(url)).result, 'active');
    globalThis.fetch = board(['/job/Elsewhere/Other_R00-00040']);
    assert.equal((await checkLivenessViaApi(url)).result, 'expired', 'another posting the search matched is not this one');
  } finally { globalThis.fetch = real; }
});

test('fetchPage: a 404 is a page gone; a redirect to a private address is no page at all (unread)', async () => {
  const { fetchPage } = await import('../scripts/apply/closed-check.mjs');
  const real = globalThis.fetch;
  try {
    globalThis.fetch = async () => new Response('<p>Not found</p>', { status: 404 });
    const gone = await fetchPage('https://acme.com/careers/job/881122');
    assert.deepEqual([gone.status, gone.finalUrl], [404, 'https://acme.com/careers/job/881122']);
    globalThis.fetch = async () => new Response(null, { status: 302, headers: { location: 'http://169.254.169.254/latest/meta-data' } });
    await assert.rejects(fetchPage('https://acme.com/careers/job/881122'), (e) => e.code === 'ECAREEROPS_BLOCKED_ADDRESS');
    assert.deepEqual(await C.checkPosting('https://acme.com/careers/job/881122', { apiCheck: none, fetchPage }), { state: 'unread' });
  } finally {
    globalThis.fetch = real;
  }
});
