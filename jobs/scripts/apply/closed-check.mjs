#!/usr/bin/env node
// The daily closed check for Morrow's Jobs (decisions §4): a plain script, no model. Looks at each
// New job's link: page gone, sent to the careers home, the board saying it's closed. For Greenhouse,
// Lever, Ashby, Workday and the like it asks the board's own listing. A page it can't read stays in
// New; it never guesses. A job he put back is never closed again. Result: each job's `closed` in job.json.
//
//   node scripts/apply/closed-check.mjs [--json]
//
// Prints { closed, open, unread, skipped, checked } on stdout. Runs when the computer is on; the
// companion runs it once a day (and on connect when a day has passed).

import { ROOT } from '../../lib/apply/jobs.mjs';
import { isMainModule } from '../../lib/shared/is-main-module.mjs';
import { checkLivenessViaApi } from '../../lib/hunt/liveness-api.mjs';
import { buildJobs } from '../../lib/jobs/list.mjs';
import { runClosedCheck } from '../../lib/jobs/closed.mjs';
import { chromium } from 'playwright';
import { checkUrlLiveness, newLivenessPage, jitteredDelayMs, sleep } from '../../lib/hunt/liveness-browser.mjs';
import { fetchResponse } from '../../providers/_http.mjs';

const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36';

const pageText = (html) => String(html ?? '').slice(0, 200000).replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>|<[^>]+>/g, ' ');

// One page, redirects followed, each hop a public address (providers/_http.mjs). Throws when it can't be
// reached or a hop is private (the caller counts that as unread); a 404 or 410 is still a page, gone.
export async function fetchPage(url) {
  let res;
  try {
    res = await fetchResponse(url, { timeoutMs: 20000, headers: { 'user-agent': UA, accept: 'text/html' } });
  } catch (e) {
    if (typeof e?.status !== 'number') throw e;
    return { status: e.status, finalUrl: e.url || url, text: pageText(e.body) };
  }
  return { status: res.status, finalUrl: res.url || url, text: pageText(await res.text()) };
}

// The jobs worth checking: New (both sections), not dropped or closed already by a put-back rule.
export function candidates(root = ROOT) {
  return buildJobs({ root }).jobs.filter(j => (j.state === 'new' || j.state === 'account' || j.state === 'closed') && j.url).map(j => ({ num: j.num, url: j.url }));
}

export async function main({ root = ROOT, apiCheck = checkLivenessViaApi, fetcher = fetchPage, render = null, budgetMs = Infinity, pause = () => new Promise(r => setTimeout(r, 400)) } = {}) {
  const jobs = candidates(root);
  const found = await runClosedCheck(jobs, { root, apiCheck, fetchPage: fetcher, render, budgetMs, pause });
  return { ...found, checked: jobs.length };
}

// A page the plain fetch can't read, drawn in its own headless Chromium (never a window, never the form
// browser), one at a time with a gap. { check(url) -> { state, why? }, close() }.
export function browserRender({ gapMs = 1500 } = {}) {
  let browser = null, page = null;
  return {
    async check(url) {
      if (!browser) { browser = await chromium.launch({ headless: true }); page = await newLivenessPage(browser); }
      const v = await checkUrlLiveness(page, url);
      await sleep(jitteredDelayMs(gapMs));
      if (v.result === 'expired') return { state: 'closed', why: 'The page says it\'s closed' };
      return v.result === 'active' ? { state: 'open' } : { state: 'unread' };
    },
    async close() { if (browser) await browser.close().catch(() => {}); },
  };
}

if (isMainModule(import.meta.url)) {
  // The companion gives the whole check 15 minutes; the browser rung gets 10 of them.
  const render = browserRender();
  main({ render: (url) => render.check(url), budgetMs: 10 * 60 * 1000 })
    .then(r => console.log(JSON.stringify(r)))
    .catch(e => { console.error(`closed-check: ${String(e.message || e).split('\n')[0]}`); process.exitCode = 1; })
    .finally(() => render.close());
}
