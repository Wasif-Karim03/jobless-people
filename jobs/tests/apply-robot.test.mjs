// tests/apply-robot.test.mjs — the robot check as they see it (lib/apply/robot.mjs) and form.mjs robot: none, open,
// passed, a box, or waiting (a closed puzzle is hidden, an invisible check's box is 0 by 0); --wait ends when it
// passes, when the page moves on, or soon after a puzzle closes unsolved (October 30: two closed while their
// ask waited). Headless Chromium on local pages.
import { pass, fail } from './helpers.mjs';
import assert from 'node:assert';
import { createServer } from 'node:http';
import { existsSync, rmSync } from 'fs';
import { spawnSync } from 'child_process';
import { chromium } from 'playwright';
import { robotState, waitRobot } from '../lib/apply/robot.mjs';
import { robotLines, SUBS } from '../scripts/apply/form.mjs';
import { makeRoot } from './fixtures/jobs-env.mjs';

const ok = (name, fn) => { try { fn(); pass(name); } catch (e) { fail(`${name} — ${e.message}`); } };
const okAsync = async (name, fn) => { try { await fn(); pass(name); } catch (e) { fail(`${name} — ${e.message}`); } };
const form = (root, ...args) => spawnSync(process.execPath, ['scripts/apply/form.mjs', ...args], {
  env: { ...process.env, JOB_SEARCH_ROOT: root, APPLY_CDP_PORT: '1', MORROW_PIECE: '', MORROW_RUN: '' }, encoding: 'utf8', timeout: 20000,
});

// --- what form.mjs robot says ---

ok('form robot: a command of form.mjs', () => assert.ok(SUBS.includes('robot')));
ok('form robot: open: wait when they said they did it, else ask them', () => {
  const open = robotLines(7, 'open')[0];
  assert.match(open, /^#7: a robot check's puzzle is open: the person's to solve/);
  assert.match(open, /began with their "did" on it, they are at the screen: form\.mjs robot 7 --wait\. Else: form\.mjs ask 7 robot/);
});
ok('form robot: closed after their "did": a fresh one while they are at the screen; passed or none: go on', () => {
  assert.match(robotLines(7, 'waiting')[0], /no puzzle open, not passed.*after their "did": bring a fresh one .*reload the tab.*form\.mjs robot 7 --wait/);
  assert.equal(robotLines(7, 'passed')[0], '#7: the robot check passed: go on');
  assert.equal(robotLines(7, 'none')[0], '#7: no robot check on the page: go on');
});
ok('form robot: nothing found says where the tab is, and that it moved on since the last command (October 31)', () => {
  assert.equal(robotLines(7, 'none', null, 100, { now: 'a.com/questions', was: 'a.com/questions' })[0], '#7: no robot check on the page (the tab is at a.com/questions): go on');
  assert.match(robotLines(7, 'none', null, 100, { now: 'login.icims.eu/u/login/password', was: 'x.icims.com/jobs/1/login' })[0],
    /no robot check on the page \(the tab moved on since your last command: now login\.icims\.eu\/u\/login\/password, was x\.icims\.com\/jobs\/1\/login; a snapshot from before is out of date\): go on$/);
  assert.match(robotLines(7, 'passed', null, 100, { now: 'a.com/x', was: null })[0], /^#7: the robot check passed \(the tab is at a\.com\/x\): go on$/);
});
ok('form robot --wait: passed, or the page moved on: go on', () => {
  assert.equal(robotLines(7, 'passed', { moved: false })[0], '#7: the robot check passed: go on');
  assert.equal(robotLines(7, 'none', { moved: true })[0], '#7: the robot check passed and the page moved on: go on');
  assert.match(robotLines(7, 'waiting', { moved: true })[0], /moved on: go on\. On this page, a robot check is on the page/);
});
ok('form robot --wait: still open: wait again; closed unsolved: a fresh one, then ask', () => {
  assert.match(robotLines(7, 'open', { moved: false })[0], /still theirs after 100 s.*form\.mjs robot 7 --wait again/);
  const closed = robotLines(7, 'waiting', { moved: false })[0];
  assert.match(closed, /reload the tab, put back what the reload cleared, press the control that brings it, then form\.mjs robot 7 --wait/);
  assert.match(closed, /again: form\.mjs ask 7 robot/);
});

const root = makeRoot();
try {
  const r = form(root, 'robot', '7', '--wait');
  ok('form robot: with no browser, says the job\'s tab is not open', () => { assert.equal(r.status, 2); assert.match(r.stdout, /tab is not open.*form\.mjs begin 7 --here/); });
} finally { rmSync(root, { recursive: true, force: true }); }

// --- on a page ---

const CHALLENGE = (style) => `<iframe class=challenge src="/hcaptcha.com/challenge" style="position:fixed;left:10px;width:400px;height:580px;${style}"></iframe>`;
const INVISIBLE = '<iframe src="/hcaptcha.com/checkbox" style="width:0;height:0;border:0"></iframe><textarea name="h-captcha-response" style="display:none"></textarea>';
// In `ms`, the puzzle closes as hCaptcha closes one: hidden, off the page; with their answer in the form when solved.
const closeIn = (page, ms, token) => page.evaluate(([ms, token]) => setTimeout(() => {
  document.querySelector('.challenge').style.cssText = 'position:absolute;top:-10000px;width:400px;height:580px;visibility:hidden';
  if (token) document.querySelector('textarea').value = token;
}, ms), [ms, token]);

if (!existsSync(chromium.executablePath())) {
  pass('robot check: skipped, Chromium is not installed');
} else {
  // iCIMS: the form is a frame inside the page, and after a solve that frame goes on to its next page.
  const server = createServer((req, res) => {
    res.setHeader('content-type', 'text/html');
    if (req.url === '/outer') return res.end('<iframe name=form src="/form" style="width:900px;height:700px"></iframe>');
    if (req.url === '/form') return res.end(`<form>${INVISIBLE}${CHALLENGE('top:10px')}<button type=button>Submit Profile</button></form>`);
    if (req.url === '/next') return res.end('<h1>Candidate Questions</h1>');
    res.statusCode = 404; res.end('');
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({ headless: true });
  try {
    const page = await browser.newPage({ viewport: { width: 1000, height: 800 } });
    const at = async (html) => { await page.goto(`${base}/blank`); await page.setContent(`<form>${html}</form>`); };

    await okAsync('robot check: none on a plain page', async () => { await at('<input name=email>'); assert.equal(await robotState(page), 'none'); });
    await okAsync('robot check: a puzzle shown at its size is open', async () => { await at(INVISIBLE + CHALLENGE('top:10px')); assert.equal(await robotState(page), 'open'); });
    await okAsync('robot check: a closed puzzle (hidden, off the page) with no answer is waiting, not open', async () => {
      await at(INVISIBLE + CHALLENGE('top:-10000px;visibility:hidden'));
      assert.equal(await robotState(page), 'waiting');
    });
    await okAsync('robot check: its answer in the form is passed', async () => {
      await at(INVISIBLE + CHALLENGE('top:-10000px;visibility:hidden'));
      await page.evaluate(() => { document.querySelector('textarea').value = 'P1_abc'; });
      assert.equal(await robotState(page), 'passed');
    });
    await okAsync('robot check: a check box shown, not ticked, is a box', async () => {
      await at('<iframe src="/hcaptcha.com/checkbox" style="width:303px;height:78px"></iframe><textarea name="h-captcha-response" style="display:none"></textarea>');
      assert.equal(await robotState(page), 'box');
    });
    // November 1: Greenhouse's invisible reCAPTCHA shows its logo in the corner, read as a box 6 times (#784 three runs).
    const BADGE = '<div class="grecaptcha-badge"><iframe src="/recaptcha/enterprise/anchor?k=x&size=invisible" style="width:256px;height:60px"></iframe></div><textarea name="g-recaptcha-response" style="display:none"></textarea>';
    await okAsync('robot check: an invisible reCAPTCHA\'s corner logo is no box: waiting; its puzzle shown is open', async () => {
      await at(BADGE); assert.equal(await robotState(page), 'waiting');
      await at(BADGE + '<iframe src="/recaptcha/enterprise/bframe" style="position:fixed;top:1px;width:400px;height:580px"></iframe>'); assert.equal(await robotState(page), 'open');
    });

    await okAsync('robot --wait: they solve the open puzzle: passed, at once', async () => {
      await at(INVISIBLE + CHALLENGE('top:10px'));
      await closeIn(page, 500, 'P1_abc');
      const t = Date.now();
      const res = await waitRobot(page, { ms: 10000, every: 200, grace: 3000 });
      assert.deepEqual(res, { state: 'passed', moved: false });
      assert.ok(Date.now() - t < 3000, `${Date.now() - t} ms`);
    });
    await okAsync('robot --wait: the puzzle closes unsolved: waiting, soon after, not at the end of the wait', async () => {
      await at(INVISIBLE + CHALLENGE('top:10px'));
      await closeIn(page, 300, '');
      const t = Date.now();
      const res = await waitRobot(page, { ms: 20000, every: 200, grace: 1000 });
      assert.deepEqual(res, { state: 'waiting', moved: false });
      assert.ok(Date.now() - t < 5000, `${Date.now() - t} ms`);
    });
    await okAsync('robot --wait: still open when the wait runs out: open', async () => {
      await at(INVISIBLE + CHALLENGE('top:10px'));
      assert.deepEqual(await waitRobot(page, { ms: 800, every: 200, grace: 3000 }), { state: 'open', moved: false });
    });
    await okAsync('robot --wait: the form\'s frame goes on to its next page: moved on', async () => {
      await page.goto(`${base}/outer`);
      await page.waitForFunction(() => document.querySelector('iframe')?.contentDocument?.querySelector('button'));
      assert.equal(await robotState(page), 'open');
      await page.evaluate(() => setTimeout(() => { document.querySelector('iframe').src = '/next'; }, 400));
      const res = await waitRobot(page, { ms: 10000, every: 200, grace: 3000 });
      assert.equal(res.moved, true);
      assert.equal(res.state, 'none');
    });
    // November 1: a site's own picture captcha, missed 6 times (8 runs, 7.2M).
    const PICTURE = (value = '') => `<p>Type the captcha shown to go on.</p><img alt="captcha" src="data:image/gif;base64,R0lGODlhAQABAAAAACw=" width="120" height="40">
      <label for="cap">Enter the captcha as given below</label><input id="cap" value="${value}"><button type="button">Refresh Captcha</button>`;
    await okAsync('robot check: a site\'s own picture captcha with its box empty is open; filled, passed', async () => {
      await at(PICTURE()); assert.equal(await robotState(page), 'open');
      await at(PICTURE('x7Kq2')); assert.equal(await robotState(page), 'passed');
    });
    await okAsync('robot check: "captcha" in the page\'s prose alone is none', async () => {
      await at('<p>This form has no captcha.</p><input name=email>'); assert.equal(await robotState(page), 'none');
    });
    await okAsync('robot --wait: a picture captcha they typed is waited on until the page goes on', async () => {
      await at(PICTURE());
      await page.evaluate(() => {
        window.captchaTimeline = {};
        setTimeout(() => { document.getElementById('cap').value = 'x7Kq2'; window.captchaTimeline.typed = performance.now(); }, 300);
        setTimeout(() => { document.querySelector('form').innerHTML = '<h1>Welcome</h1>'; window.captchaTimeline.removed = performance.now(); }, 1500);
      });
      const res = await waitRobot(page, { ms: 10000, every: 200, grace: 3000 });
      assert.equal(res.state, 'none');
      const timeline = await page.evaluate(() => window.captchaTimeline);
      assert.ok(timeline.removed >= timeline.typed, 'returned before the typed challenge was removed');
    });
  } finally {
    await browser.close();
    server.close();
  }
}
