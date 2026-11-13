// Per-ATS knowledge the Morrow helpers still need: where a job's form lives, the id that finds its
// tab, its submit control (to say whether the form is at its last page) and how to read what happened
// after it was pressed. The agent works the page itself (modes/morrow.md).

const pause = (ms) => new Promise(r => setTimeout(r, ms));

export const CONFIRM = /thank(s| you) for (your )?(applying|application|interest)|application (has been |was )?(received|submitted|complete)|we('ve| have) received your application|your (information|resume|r[ée]sum[ée]|submission) (has been|was) received|successfully (submitted|applied)|your application is (in|complete)/i;
export const CODE = /(security|verification|confirmation) code|enter the (code|pin)\b|(code|pin) (was |has been )?sent to|(sent|emailed) (you )?a (code|pin)\b/i;

async function bodyText(page) {
  try { return await page.locator('body').innerText({ timeout: 5000 }); } catch { return ''; }
}

// Visible bot-check challenge (a puzzle the user must solve), not the invisible badge.
// Read from the page's iframe elements: frames attached over CDP often report empty URLs.
export async function challengeVisible(page) {
  return page.evaluate(() => [...document.querySelectorAll('iframe')].some(f => {
    const src = f.getAttribute('src') || '';
    if (!/hcaptcha|recaptcha\/(api2|enterprise)\/bframe|challenges\.cloudflare\.com|arkoselabs|funcaptcha/.test(src)) return false;
    const r = f.getBoundingClientRect();
    let el = f, shown = true;
    for (; el; el = el.parentElement) {
      const st = getComputedStyle(el);
      if (st.visibility === 'hidden' || st.display === 'none' || Number(st.opacity) === 0) { shown = false; break; }
    }
    return shown && r.width > 200 && r.height > 200;
  }));
}

export async function fieldErrors(page) {
  return page.evaluate(() => {
    const out = new Set();
    for (const el of document.querySelectorAll('[aria-invalid="true"], .error, [class*="error" i], [role="alert"]')) {
      const t = (el.innerText || '').replace(/\s+/g, ' ').trim();
      const r = el.getBoundingClientRect();
      if (t && t.length < 200 && (r.width || r.height)) out.add(t);
    }
    return [...out].slice(0, 12);
  });
}

// A candidate profile that lists an application as applied today (#1843, October 29: after Submit, Oracle goes to
// my-profile, "Software Engineer … Applied on 10/29/2026", with no thank-you words).
export function appliedToday(text, now = new Date()) {
  const [m, d, y] = [now.getMonth() + 1, now.getDate(), now.getFullYear()];
  return new RegExp(`\\bapplied on\\s+0?${m}/0?${d}/${y}\\b`, 'i').test(String(text || ''));
}

// What the page says after the submit control was pressed: confirmation, email code, challenge,
// validation errors, or unknown. `page` is a page or the form's frame.
export async function readOutcome(page, { before = '', waitMs = 20000, confirmUrl = null } = {}) {
  const t0 = Date.now();
  let gone = false; // a modal iframe form closes itself once it submits
  while (Date.now() - t0 < waitMs) {
    await pause(1500);
    if (page.isDetached?.()) { page = page.page().mainFrame(); gone = true; }
    const text = await bodyText(page);
    if (CONFIRM.test(text)) return { state: 'submitted', evidence: (text.match(CONFIRM) || [''])[0], url: page.url() };
    if (confirmUrl?.test(page.url())) return { state: 'submitted', evidence: 'confirmation page', url: page.url() };
    if (appliedToday(text) && !appliedToday(before)) return { state: 'submitted', evidence: (text.match(/applied on\s+[\d/]+/i) || [''])[0], url: page.url() };
    if (CODE.test(text) && !CODE.test(before)) return { state: 'needs-code', evidence: (text.match(CODE) || [''])[0], url: page.url() };
    if (await challengeVisible(page).catch(() => false)) return { state: 'needs-human', evidence: 'bot-check challenge is showing', url: page.url() };
  }
  if (page.isDetached?.()) { page = page.page().mainFrame(); gone = true; }
  if (gone) return { state: 'unknown', evidence: 'the form closed after Submit; check the inbox for a receipt', url: page.url() };
  const errors = await fieldErrors(page).catch(() => []);
  return { state: errors.length ? 'invalid' : 'unknown', errors, url: page.url() };
}

function urlOf(s) { try { return new URL(s); } catch { return null; } }

const FORM_FIELDS = 'input:not([type=hidden]):not([type=search]):not([name*="keyword" i]):visible, textarea:visible, select:visible';

// The frame holding the form: the page itself, or an iframe (PCRecruiter, iCIMS) when that is where the fields are.
export async function formFrame(page) {
  // Visible fields decide; a hidden file input or a Next or Submit button breaks a tie.
  const count = async (f) => (await f.locator(FORM_FIELDS).count().catch(() => 0))
    + ((await f.locator('input[type=file]').count().catch(() => 0)) ? 0.5 : 0)
    + ((await nextButton(f).count().catch(() => 0)) ? 0.25 : 0)
    + ((await namedButton(f, /^\s*submit( (my |your )?application)?\s*$/i).count().catch(() => 0)) ? 0.25 : 0);
  let best = { f: page.mainFrame(), n: await count(page.mainFrame()) };
  for (const f of page.frames()) {
    // A cross-site frame's URL can read empty over CDP (ttcportals), so only the main frame is skipped.
    if (f === page.mainFrame()) continue;
    const n = await count(f);
    if (n > best.n) best = { f, n };
  }
  return best.f;
}

// The visible submit control; generic forms name it many ways, and the last one on the page is the form's.
function namedButton(page, re) {
  return page.locator('button:visible, input[type=submit]:visible, [role=button]:visible').filter({ hasText: re }).last();
}

// Multi-page portals: the control that moves to the next page (never Submit).
const NEXT_LINK = ['a[href="#"]', 'a[href^="javascript:" i]', 'a[class*="btn" i]', 'a[class*="button" i]'].map(s => `form ${s}:visible`).join(', ');
function nextButton(page) {
  return page.locator(`button:visible, input[type=submit]:visible, [role=button]:visible, ${NEXT_LINK}`)
    .filter({ hasText: /^\s*(next|continue|next step|save (and|&) continue|save (and|&) next|proceed)\s*[>›»→]?\s*$/i }).last();
}

export const SITES = {
  greenhouse: {
    name: 'greenhouse',
    formUrl(url) {
      const u = urlOf(url);
      if (!u) return url;
      if (u.hostname.endsWith('greenhouse.io')) return url.split('#')[0];
      // Company-site embed: ?gh_jid=ID&board=slug (CoreWeave and others). The hosted board
      // redirects such companies back to their own site, so open the embed form itself.
      const id = u.searchParams.get('gh_jid') || (u.search.match(/[?&](\d{6,})/) || [])[1];
      const board = u.searchParams.get('board') || u.searchParams.get('gh_board');
      return board && id ? `https://job-boards.greenhouse.io/embed/job_app?for=${board}&token=${id}` : url;
    },
    marker(url) { return (String(url).match(/(\d{6,})/) || [])[1] || url; },
    submitButton: (page) => page.locator('button[type="submit"]:has-text("Submit"), input[type="submit"]').first(),
    confirmUrl: /greenhouse\.io\/.*\/confirmation\b/,
  },
  lever: {
    name: 'lever',
    formUrl(url) {
      const u = urlOf(url);
      if (!u) return url;
      const path = u.pathname.replace(/\/+$/, '');
      return `${u.origin}${path.endsWith('/apply') ? path : `${path}/apply`}`;
    },
    marker(url) { return (String(url).match(/[0-9a-f]{8}-[0-9a-f-]{27,}/i) || [])[0] || url; },
    submitButton: (page) => page.locator('#btn-submit, button:has-text("Submit application")').first(),
    confirmUrl: /lever\.co\/.*\/thanks\b/,
  },
  ashby: {
    name: 'ashby',
    formUrl(url) {
      const u = urlOf(url);
      if (!u) return url;
      const path = u.pathname.replace(/\/+$/, '');
      return `${u.origin}${path.endsWith('/application') ? path : `${path}/application`}`;
    },
    marker(url) { return (String(url).match(/[0-9a-f]{8}-[0-9a-f-]{27,}/i) || [])[0] || url; },
    submitButton: (page) => page.locator('button:has-text("Submit Application"), button:has-text("Submit application")').first(),
  },
  rippling: {
    name: 'rippling',
    formUrl(url) { return url.split('?')[0].replace(/\/apply$/, ''); },
    marker(url) { return (String(url).match(/[0-9a-f]{8}-[0-9a-f-]{27,}/i) || [])[0] || url; },
    submitButton: (page) => namedButton(page, /^\s*(apply|submit( application)?)\s*$/i),
  },
  workday: {
    name: 'workday',
    formUrl(url) {
      const base = url.split('?')[0].replace(/\/+$/, '').replace(/\/apply(\/.*)?$/, '');
      return `${base}/apply/applyManually`;
    },
    marker(url) { return (String(url).split('?')[0].replace(/\/apply(\/.*)?$/, '').match(/_([A-Za-z]*-?\d[\w-]*)$/) || [])[1] || url; },
    submitButton: (page) => page.locator('[data-automation-id="pageFooterNextButton"]').filter({ hasText: /^\s*submit\s*$/i }),
  },
  generic: {
    name: 'generic',
    formUrl(url) { return url; },
    // A query id names the job where every posting has the same path: a state job
    // board's vacancyDetailsView.cfm?id= (one job took another's tab), UKG's OpportunityDetail?opportunityId=.
    marker(url) {
      const u = urlOf(url);
      if (!u) return url;
      const id = [...u.searchParams].find(([k, v]) => /^(id|jid|.*(job|req|requisition|vacancy|posting|opportunity|position)_?id)$/i.test(k) && /^[\w-]{4,}$/.test(v));
      return id ? `${id[0]}=${id[1]}` : (u.pathname.match(/[\w-]{5,}/g) || [u.hostname]).pop();
    },
    submitButton: (page) => namedButton(page, /^\s*(submit( (my |your )?application)?|apply( now)?|send( application)?|complete( application)?|finish)\s*$/i),
  },
};
// SuccessFactors' lists take an option by a click only: typed words and Enter leave them empty, and an arrow often
// opens on the second click (November 1: nine lists set by hand, 42 turns).
SITES.successfactors = { ...SITES.generic, name: 'successfactors', clickLists: true };

export function siteFor(ats) {
  return SITES[ats] || SITES.generic;
}
