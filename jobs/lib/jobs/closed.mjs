// The daily closed check (decisions §4 "The check behind Closed"): a plain script, no model. For a
// big board it asks the board's own listing; for any other page it reads the page. A page it can't
// read stays in New; it never guesses. Each job keeps what was found in job.json, through the store:
//   closed: { state: "closed"|"open"|"unsure", why?, at, checkedAt, putBackAt? }
// and data/morrow/closed.json keeps when the last check ran. A job he put back is never closed again.

import { join } from 'path';
import { ROOT } from '../apply/jobs.mjs';
import { classifyLiveness } from '../hunt/liveness-core.mjs';
import { isAtsPosting } from '../hunt/liveness-api.mjs';
import { jobNumbers, readJob as readJobFile } from '../store/job.mjs';
import { changeJob, withStore } from '../store/write.mjs';
import { morrowDir, readJson, writeJson } from './store.mjs';

export const closedFile = (root = ROOT) => join(morrowDir(root), 'closed.json');

// What the checks found, as { checkedAt, jobs: { "<num>": { state, why?, at, checkedAt, putBackAt? } } }.
// The check's "unread" is the store's "unsure".
export const readClosed = (root = ROOT) => {
  const jobs = {};
  for (const n of jobNumbers(root)) {
    const c = readJobFile(root, n)?.closed;
    if (c) jobs[n] = { ...c, state: c.state === 'unsure' ? 'unread' : c.state };
  }
  return { checkedAt: readJson(closedFile(root), {})?.checkedAt || null, jobs };
};

// Closed now: judged closed, and not put back since.
export const closedWhy = (closed, num) => {
  const e = closed.jobs?.[num];
  return e && e.state === 'closed' && !e.putBackAt ? e.why || 'Page gone' : null;
};

// One job's closed record, written through the store (a hand-edited job.json is refused, as any write).
function setClosed(root, num, entry) {
  withStore(root, () => changeJob(root, num, (job) => {
    const next = { ...entry, state: entry.state === 'unread' ? 'unsure' : entry.state, checkedAt: entry.checkedAt ?? null };
    for (const k of Object.keys(next)) if (next[k] === undefined) delete next[k];
    if (JSON.stringify(job.closed) === JSON.stringify(next)) return null;
    job.closed = next;
    return job;
  }));
}

export function markPutBack(num, { root = ROOT, now = new Date().toISOString() } = {}) {
  const had = readJobFile(root, num)?.closed || {};
  setClosed(root, num, { state: 'open', at: now, checkedAt: had.checkedAt ?? null, putBackAt: now });
}

const BOARD = { greenhouse: 'Greenhouse', lever: 'Lever', ashby: 'Ashby', workday: 'Workday', smartrecruiters: 'SmartRecruiters', workable: 'Workable' };
const segments = (u) => { try { return new URL(u).pathname.split('/').filter(Boolean); } catch { return []; } };
const ID_TOKEN = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|\d{4,}/i;

// One posting: { state: 'closed', why } | { state: 'open' } | { state: 'unread' }.
// apiCheck(url) is lib/liveness-api's checkLivenessViaApi; fetchPage(url) -> { status, finalUrl, text }.
export async function checkPosting(url, { apiCheck, fetchPage }) {
  if (!url || !/^https?:\/\//i.test(url)) return { state: 'unread' };
  try {
    const api = await apiCheck?.(url);
    if (api?.result === 'expired') {
      const board = BOARD[String(api.code).split('_')[0]];
      return { state: 'closed', why: board ? `${board} says it's closed` : 'Page gone' };
    }
    if (api?.result === 'active') return { state: 'open' };
  } catch { /* the board didn't answer: read the page */ }
  let page;
  try { page = await fetchPage?.(url); } catch { return { state: 'unread' }; }
  if (!page || typeof page.status !== 'number') return { state: 'unread' };
  if (page.status === 404 || page.status === 410) return { state: 'closed', why: 'Page gone' };
  if (page.status < 200 || page.status >= 400) return { state: 'unread' };
  const finalUrl = page.finalUrl || url;
  const id = (url.match(ID_TOKEN) || [])[0];
  const was = segments(url), now = segments(finalUrl);
  // On a board with its own API the API settles a close; a redirect it left unexplained is the board away, not the
  // posting gone (October 31, 06:08: Workday's Saturday maintenance sent 13 Workday postings to one page, and
  // they were closed until the 22:16 check found them open).
  if (was.length >= 2 && now.length <= 1 && (!id || !finalUrl.includes(id))) return isAtsPosting(url) ? { state: 'unread' } : { state: 'closed', why: 'Goes to the careers page' };
  const verdict = classifyLiveness({ status: page.status, requestedUrl: url, finalUrl, bodyText: page.text || '' });
  if (verdict.result === 'expired' && verdict.code === 'expired_body') return { state: 'closed', why: 'The page says it\'s closed' };
  if (verdict.result === 'expired' && verdict.code === 'expired_url') return { state: 'closed', why: 'Page gone' };
  if (verdict.result === 'active') return { state: 'open' };
  return { state: 'unread' };
}

// Check these jobs ([{ num, url }]) and keep what was found. A put-back job is skipped for good.
// render(url), when given, reads a page the plain fetch couldn't in a headless browser (iCIMS, SmartRecruiters,
// LinkedIn and the like draw the posting with script: 58 of his New jobs stayed unread, October 29), within
// budgetMs for the whole run; past it, the rest stay unread.
export async function runClosedCheck(jobs, { root = ROOT, apiCheck, fetchPage, render = null, budgetMs = Infinity, now = new Date().toISOString(), pause = async () => {}, clock = Date.now } = {}) {
  const closed = readClosed(root);
  const found = { closed: 0, open: 0, unread: 0, skipped: 0, ...(render ? { rendered: 0 } : {}) };
  const start = clock();
  for (const job of jobs) {
    const had = closed.jobs[job.num];
    if (had?.putBackAt) { found.skipped++; continue; }
    let r = await checkPosting(job.url, { apiCheck, fetchPage });
    if (r.state === 'unread' && render && job.url && clock() - start < budgetMs) {
      found.rendered++;
      r = await render(job.url).catch(() => ({ state: 'unread' })) || { state: 'unread' };
    }
    // A page it can't read changes nothing: a closed job stays closed, a new one stays new.
    if (r.state === 'unread') { setClosed(root, job.num, { ...(had || {}), state: had?.state === 'closed' ? 'closed' : 'unread', at: had?.at || now, checkedAt: now }); found.unread++; }
    else { setClosed(root, job.num, { state: r.state, ...(r.why ? { why: r.why } : {}), at: had?.state === r.state ? had.at : now, checkedAt: now }); found[r.state]++; }
    await pause();
  }
  writeJson(closedFile(root), { checkedAt: now });
  return found;
}

export const checkDue = (root = ROOT, now = Date.now()) => {
  const at = readClosed(root).checkedAt;
  return !at || now - Date.parse(at) >= 20 * 3600 * 1000;
};
