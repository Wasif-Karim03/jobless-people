// A robot check on the job's page (hCaptcha, reCAPTCHA, Cloudflare, Arkose, a site's own picture captcha), as he sees it in the live view.
// It is his to solve, never the agent's. A puzzle lasts minutes and an ask can wait hours (October 30: two
// closed unsolved, their buttons stayed greyed, and each "I did it" found
// nothing to solve), so when he says he did it the agent reads where it stands and, if it closed, opens a
// fresh one while he is at the screen and waits for it here. Reads only: nothing here touches the page.

export const ROBOT_FRAME = 'iframe[src*="hcaptcha.com"], iframe[src*="recaptcha"], iframe[src*="challenges.cloudflare.com"], iframe[src*="arkoselabs"]';
const ROBOT_URL = /hcaptcha\.com|recaptcha|challenges\.cloudflare\.com|arkoselabs/;
const TOKEN = 'textarea[name="h-captcha-response"], textarea[name="g-recaptcha-response"], input[name="cf-turnstile-response"]';
// An invisible reCAPTCHA's logo in the page's corner (256×60): no box to tick (Greenhouse, November 1: 6 asks for none).
const BADGE = /[?&]size=invisible\b/;
const pause = (ms) => new Promise(r => setTimeout(r, ms));

export const ROBOT_WORDS = {
  none: 'no robot check on the page',
  passed: 'the robot check passed',
  open: "a robot check's puzzle is open: the person's to solve in the live view",
  box: "a robot check's box is on the page, not ticked: the person's to tick in the live view",
  waiting: 'a robot check is on the page with no puzzle open, not passed: the press that brings it has not happened, or its puzzle closed unsolved (the control that brought it then stays greyed)',
};

// A site's own captcha, named by its words: a box, button or picture whose label, name or alt says "captcha" (one
// site's "Enter the captcha as given below", Refresh Captcha, Play audio captcha: missed 6 times, 8 runs, 7.2M, November 1).
// Page prose doesn't count. Runs in the page: null, or whether a box for its answer is shown and filled.
function captchaByWords() {
  const shown = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden'; };
  const said = (el) => [el.getAttribute('aria-label'), el.getAttribute('name'), el.id, el.getAttribute('placeholder'), el.getAttribute('alt'), el.getAttribute('title'),
    el.matches('button, [role=button]') ? el.innerText : '', ...[...(el.labels || [])].map(l => l.innerText)].join(' ');
  const hits = [...document.querySelectorAll('input:not([type=hidden]), textarea, button, [role=button], img, canvas')].filter(el => shown(el) && /captcha/i.test(said(el)));
  if (!hits.length) return null;
  const boxes = hits.filter(el => el.matches('input, textarea'));
  return { box: boxes.length > 0, filled: boxes.some(b => String(b.value || '').trim()) };
}

// The site's own captcha on the page: open (his to read and type), typed (its box filled), or null.
async function wordState(page) {
  let typed = false;
  for (const f of page.frames()) {
    if (ROBOT_URL.test(f.url())) continue;
    const c = await f.evaluate(captchaByWords).catch(() => null);
    if (c && !(c.box && c.filled)) return 'open';
    if (c) typed = true;
  }
  return typed ? 'typed' : null;
}

// none | open (a puzzle's frame shown at a puzzle's size, or a site's own captcha with its box empty) | passed (its
// answer is in the form) | box (a check box shown, not ticked) | waiting (on the page, nothing shown: a closed puzzle is
// hidden, an invisible check's box is 0 by 0).
export async function robotState(page) {
  const words = await wordState(page);
  if (words === 'open') return 'open';
  let found = !!words, box = false;
  for (const f of page.frames()) {
    const frames = f.locator(ROBOT_FRAME);
    const n = await frames.count().catch(() => 0);
    for (let i = 0; i < n; i++) {
      found = true;
      if (!(await frames.nth(i).isVisible().catch(() => false))) continue;
      const r = await frames.nth(i).boundingBox().catch(() => null);
      if (r && r.width >= 200 && r.height >= 200) return 'open';
      if (r && r.width >= 100 && r.height >= 40 && !BADGE.test((await frames.nth(i).getAttribute('src').catch(() => '')) || '')) box = true;
    }
    const tokens = f.locator(TOKEN);
    const t = await tokens.count().catch(() => 0);
    for (let i = 0; i < t; i++) {
      found = true;
      if ((await tokens.nth(i).inputValue({ timeout: 1000 }).catch(() => '')).trim()) return 'passed';
    }
  }
  return !found ? 'none' : box ? 'box' : words === 'typed' ? 'passed' : 'waiting';
}

// The page's own addresses, its frames' too (iCIMS's form is a frame inside the page): when they change, the page moved on.
const whereOf = (page) => page.frames().map(f => f.url()).filter(u => u && u !== 'about:blank' && !ROBOT_URL.test(u)).join(' ');

// While the check is his: until it passes or the page moves on, or `ms` (a piece's command ends at 2 min). Nothing
// open and nothing passed for `grace` ends it sooner: the puzzle closed unsolved, or the press brought none. A site's
// own captcha typed is his to send too: waited for until the page moves on or the captcha goes.
export async function waitRobot(page, { ms = 100000, every = 2000, grace = 15000 } = {}) {
  const from = whereOf(page);
  const end = Date.now() + ms;
  let state = await robotState(page);
  let shut = 0;
  for (;;) {
    if (state === 'none' || whereOf(page) !== from) break;
    if (state === 'passed' && (await wordState(page).catch(() => null)) !== 'typed') {
      // A custom challenge can disappear between reads while the form updates
      // at the same URL. Return its current state, not the earlier typed state.
      state = await robotState(page).catch(() => state);
      if (state === 'passed' || state === 'none' || whereOf(page) !== from) break;
    }
    shut = state === 'waiting' ? shut + every : 0;
    if (shut > grace || Date.now() + every > end) break;
    await pause(every);
    state = await robotState(page).catch(() => state);
  }
  return { state, moved: whereOf(page) !== from };
}
