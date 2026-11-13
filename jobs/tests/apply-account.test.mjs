// tests/apply-account.test.mjs — the account helper (scripts/apply/account.mjs): the password rule, the
// site record, which tab is the job's, `made`, `mail`, and `password` on local sign-in pages.
// Never touches the Keychain or career-ops' browser: importing the script does not run it.
import { pass, fail } from './helpers.mjs';
import assert from 'node:assert';
import { createServer } from 'node:http';
import { existsSync, mkdtempSync, readFileSync, rmSync } from 'fs';
import { join } from 'path';
import { tmpdir } from 'os';
import { spawnSync } from 'child_process';
import { chromium } from 'playwright';
import { passwordProblem, readAccounts, writeAccounts, sameSite, errorLine, pickJobTab, typePassword, SUBS } from '../scripts/apply/account.mjs';
import { makeRoot } from './fixtures/jobs-env.mjs';

const ok = (name, fn) => { try { fn(); pass(name); } catch (e) { fail(`${name} — ${e.message}`); } };
const okAsync = async (name, fn) => { try { await fn(); pass(name); } catch (e) { fail(`${name} — ${e.message}`); } };
const account = (root, ...args) => spawnSync(process.execPath, ['scripts/apply/account.mjs', ...args], { encoding: 'utf8', timeout: 15000, env: { ...process.env, JOB_SEARCH_ROOT: root, APPLY_CDP_PORT: '1' } });

ok('account: the subcommands are password, mail and made', () => assert.deepEqual(SUBS, ['password', 'mail', 'made']));
ok('account: a strong password passes', () => assert.strictEqual(passwordProblem('Tr4il-Mix-2026!'), null));
ok('account: short is refused', () => assert.match(passwordProblem('Ab1!x'), /10 characters/));
ok('account: missing a class is refused', () => {
  assert.match(passwordProblem('alllowercase1!'), /upper and lower/);
  assert.match(passwordProblem('NoDigitsHere!!'), /digit/);
  assert.match(passwordProblem('NoSymbols12345'), /symbol/);
});
ok('account: quotes, backslashes and spaces are refused (they would break the Keychain call)', () => {
  for (const pw of ['Abcdef12"!x', 'Abcdef12\\!x', 'Abc def12!x']) assert.match(passwordProblem(pw), /quotes/);
});

ok('account: the site record round-trips hosts and dates, nothing else', () => {
  const file = join(mkdtempSync(join(tmpdir(), 'apply-accounts-')), 'apply-accounts.tsv');
  assert.equal(readAccounts(file).size, 0);
  writeAccounts(new Map([['homedepot.wd5.myworkdayjobs.com', { first: '2026-10-14', last: '2026-10-14', result: 'ok' }]]), file);
  const back = readAccounts(file);
  assert.deepEqual(back.get('homedepot.wd5.myworkdayjobs.com'), { first: '2026-10-14', last: '2026-10-14', result: 'ok' });
  assert.equal(readFileSync(file, 'utf8').split('\n')[0], 'host\tfirst\tlast\tresult');
});

ok('sameSite: the same registrable domain or ATS family, https only', () => {
  assert.ok(sameSite('aoins.wd5.myworkdayjobs.com', 'https://wd5.myworkday.com/aoins/verify?t=1'));
  assert.ok(sameSite('jobs.acme.com', 'https://mail.acme.com/v/1'));
  assert.ok(sameSite('acme.icims.com', 'https://other.icims.com/x'));
  assert.ok(sameSite('jobs.acme.co.uk', 'https://www.acme.co.uk/x'));
  assert.ok(sameSite('a.ultipro.com', 'https://b.ukg.net/x'));
  assert.ok(sameSite('x.taleo.net', 'https://y.taleo.net/z'));
  assert.ok(sameSite('x.oraclecloud.com', 'https://y.oraclecloud.com/z'));
  assert.ok(sameSite('x.successfactors.com', 'https://y.sapsf.com/z'));
  assert.ok(sameSite('careers.acme.com', 'jobs.acme.com'), 'a bare host');
  assert.ok(!sameSite('acme.com', 'https://evil.com/x'));
  assert.ok(!sameSite('aoins.wd5.myworkdayjobs.com', 'https://myworkdayjobs.com.evil.com/x'));
  assert.ok(!sameSite('aoins.wd5.myworkdayjobs.com', 'http://wd5.myworkday.com/x'), 'http is refused');
  assert.ok(!sameSite('acme.co.uk', 'https://evil.co.uk/x'));
  assert.ok(!sameSite('acme.com', 'https://acme.com.evil.com/x'));
  assert.ok(!sameSite('acme.com', 'javascript:alert(1)'));
  assert.ok(!sameSite('acme.com', 'not a url'));
  assert.ok(!sameSite('x.icims.com', 'https://x.taleo.net/z'), 'two ATS families are not one site');
  assert.ok(!sameSite('10.0.0.1', '20.0.0.1'), 'two addresses are two sites');
  assert.ok(!sameSite('localhost', '127.0.0.1'));
});

ok('a helper error names what went wrong, never the password (2026-10-22: "the page changed" hid it)', () => {
  const pw = 'Tr4il-Mix-2026!';
  const err = new Error(`locator.fill: Timeout 8000ms exceeded typing "${pw}"\nCall log:\n  - waiting for locator`);
  const msg = errorLine(err, pw);
  assert.ok(!msg.includes(pw), msg);
  assert.match(msg, /^locator\.fill: Timeout 8000ms exceeded/);
  assert.ok(!msg.includes('Call log'));
  assert.equal(errorLine(new Error('Target page, context or browser has been closed'), null), 'Target page, context or browser has been closed');
});

ok('pickJobTab: the run\'s own page, then the job\'s id on that site, then the newest there', () => {
  const wd = 'https://acme.wd1.myworkdayjobs.com/External/job/Denver';
  const tOne = `${wd}/Software-Test-Engineer_R00-0001`, tTwo = `${wd}/Software-Engineer-C_R00-0002/apply/applyManually`;
  const tabs = ['https://other.example/x', tOne, tTwo];
  assert.equal(pickJobTab(tabs, tOne, 'R00-0001'), 1, 'the newest on the host is the other job\'s tab: never that one');
  assert.equal(pickJobTab(tabs, `${tOne}/apply`, 'R00-0001'), 1, 'the id finds it when the page moved on');
  const login = 'https://umbrella.wd5.myworkdayjobs.com/en-US/careers/login?redirect=%2Fcareers%2Fjob%2FSeattle%2FAI-Engineer-II_R_100002';
  assert.equal(pickJobTab(['https://umbrella.wd5.myworkdayjobs.com/careers/job/Seattle/AI-Engineer_R_100001', login], 'https://umbrella.wd5.myworkdayjobs.com/careers/job/Seattle/AI-Engineer-II_R_100002', '100002'), 1);
  assert.equal(pickJobTab(tabs, `${wd}/Gone_R00-0003`, 'R00-0003'), 2, 'nothing carries the id: the newest on the host');
  assert.equal(pickJobTab(tabs, 'https://nowhere.example/a', 'x'), -1);
});

ok('made: the account on file for the job\'s site, and an account event on the job', () => {
  const root = makeRoot();
  try {
    let r = account(root, 'made', '2', 'created');
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.equal(r.stdout.trim(), '#2 beta.wd1.myworkdayjobs.com: created, on file');
    assert.match(readFileSync(join(root, 'data', 'accounts.tsv'), 'utf8'), /\nbeta\.wd1\.myworkdayjobs\.com\t\d{4}-\d\d-\d\d\t\d{4}-\d\d-\d\d\tcreated\n$/);
    r = account(root, 'made', '2', 'signed-in');
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(readFileSync(join(root, 'data', 'accounts.tsv'), 'utf8'), /\tok\n$/);
    const run = JSON.parse(readFileSync(join(root, 'data', 'jobs', '2', 'run.json'), 'utf8'));
    assert.deepEqual(run.events.map(e => [e.type, e.host, e.state]), [['account', 'beta.wd1.myworkdayjobs.com', 'created'], ['account', 'beta.wd1.myworkdayjobs.com', 'ok']]);
    assert.equal(account(root, 'made', '2', 'maybe').status, 2);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

ok('account.mjs mail <#> waits for their mail and touches nothing (#755); the old commands are refused', () => {
  const root = makeRoot();
  try {
    const r = account(root, 'mail', '755', '1');
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /^#755: waited 1 s/);
    assert.match(r.stdout, /ask 755 stuck/);
    for (const old of ['make', 'look', 'type', 'wait', 'code', 'help']) assert.equal(account(root, old, '755').status, 2, old);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

// A local sign-in page that POSTs; refuse: it answers with the form again and an error.
function signInSite({ refuse = false, create = false } = {}) {
  const posts = [];
  const page = (err = '', button = create ? 'Create Account' : 'Sign In') => `<!doctype html><title>Sign in</title>${err ? `<div role="alert">${err}</div>` : ''}<form method="post" action="/login">
    <input type="email" name="email"><input type="password" name="pw"><button type="submit">${button}</button></form>`;
  const server = createServer((req, res) => {
    res.writeHead(200, { 'content-type': 'text/html' });
    if (req.method !== 'POST') return res.end(page());
    let body = '';
    req.on('data', c => { body += c; });
    req.on('end', () => {
      posts.push(new URLSearchParams(body));
      res.end(refuse ? page('Wrong email or password') : create ? page('', 'Sign In') : '<!doctype html><title>Home</title><h1>Welcome back</h1>');
    });
  });
  return { server, posts };
}
const listen = (server) => new Promise(r => server.listen(0, () => r(server.address().port)));

if (!existsSync(chromium.executablePath())) {
  pass('account password: skipped, Chromium is not installed');
} else {
  const PW = 'Tr4il-Mix-2026!';
  const email = 'ada@example.com';
  const job = signInSite();
  const other = signInSite();
  const refusing = signInSite({ refuse: true });
  const made = signInSite({ create: true });
  const [jobPort, otherPort, refusePort, madePort] = [await listen(job.server), await listen(other.server), await listen(refusing.server), await listen(made.server)];
  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext();
  // Serve local HTTP fixtures behind intercepted HTTPS URLs, matching production's TLS boundary.
  await context.route('https://localhost:*/**', async route => {
    const response = await route.fetch({ url: route.request().url().replace('https:', 'http:') });
    await route.fulfill({ response });
  });
  try {
    // The job's site is localhost; the other site is 127.0.0.1, opened after it (the newest tab).
    const jobTab = await context.newPage();
    await jobTab.goto(`https://localhost:${jobPort}/`);
    const otherTab = await context.newPage();
    await otherTab.goto(`http://127.0.0.1:${otherPort}/`);

    await okAsync('account password: types into the job site\'s box, fills their email, presses its own Sign In; the other site\'s tab is untouched', async () => {
      const res = await typePassword(context.pages(), { hosts: ['localhost'], password: PW, email, settle: 500 });
      assert.equal(res.ok, true, res.message);
      assert.equal(res.host, 'localhost');
      assert.equal(res.message, 'localhost: password typed into 1 of 1 box(es) and "Sign In" pressed');
      assert.equal(job.posts.length, 1);
      assert.equal(job.posts[0].get('pw'), PW);
      assert.equal(job.posts[0].get('email'), email);
      assert.equal(await jobTab.title(), 'Home');
      assert.equal(other.posts.length, 0);
      assert.equal(await otherTab.locator('input[type=password]').inputValue(), '');
      assert.equal(await otherTab.locator('input[type=email]').inputValue(), '');
    });

    await okAsync('account password: no tab of the job\'s sites shows a password box: nothing typed anywhere', async () => {
      const res = await typePassword(context.pages(), { hosts: ['jobs.example.com'], password: PW, email, settle: 100 });
      assert.equal(res.ok, false);
      assert.match(res.message, /no tab on jobs\.example\.com shows a password box/);
      assert.equal(other.posts.length, 0);
      assert.equal(await otherTab.locator('input[type=password]').inputValue(), '');
    });

    await okAsync('account password: a refused sign-in clears the box and gives the site\'s words', async () => {
      const tab = await context.newPage();
      await tab.goto(`https://localhost:${refusePort}/`);
      const res = await typePassword([tab], { hosts: ['localhost'], password: PW, email, settle: 500 });
      assert.equal(res.ok, false);
      assert.equal(refusing.posts.length, 1);
      assert.match(res.message, /"Sign In" pressed; refused: .*Wrong email or password/);
      assert.match(res.message, /Forgot password.*account\.mjs mail <#>.*--press/);
      assert.ok(!res.message.includes(PW));
      assert.equal(await tab.locator('input[type=password]').inputValue(), '');
      await tab.close();
    });

    // November 1: Workday's Create Account on an email it knew came back to Sign In with no word.
    await okAsync('account password: a create that comes back to a sign-in with no word says the account may be there, and how to reset it', async () => {
      const tab = await context.newPage();
      await tab.goto(`https://localhost:${madePort}/`);
      const res = await typePassword([tab], { hosts: ['localhost'], password: PW, email, settle: 500 });
      assert.equal(res.ok, false);
      assert.equal(made.posts.length, 1);
      assert.match(res.message, /"Create Account" pressed, and the page came back to a sign-in with no word.*Forgot password/);
      assert.ok(!res.message.includes(PW));
      await tab.close();
    });

    await okAsync('account password: on the application form itself it presses nothing and leaves the box empty', async () => {
      const tab = await context.newPage();
      await tab.goto(`https://localhost:${jobPort}/`);
      await tab.setContent('<form><input type=file name=resume><input type=password name=pw><button type=button onclick="window.pressed=1">Submit Application</button></form>');
      const before = job.posts.length;
      const res = await typePassword([tab], { hosts: ['localhost'], password: PW, email, settle: 100 });
      assert.equal(res.ok, false);
      assert.match(res.message, /no sign-in or create-account button by the password box \(its buttons: "Submit Application"\)/);
      assert.equal(job.posts.length, before);
      assert.equal(await tab.evaluate(() => window.pressed || 0), 0);
      assert.equal(await tab.locator('input[type=password]').inputValue(), '');
      const named = await typePassword([tab], { hosts: ['localhost'], password: PW, email, settle: 100, press: 'Submit Application' });
      assert.equal(named.ok, false);
      assert.equal(await tab.evaluate(() => window.pressed || 0), 0);
      await tab.close();
    });

    // An Infor sign-up (October 30): name, email, password twice, an optional résumé, and "Submit".
    const signUp = `<form method="post" action="/login"><input name="first"><input type="email" name="email"><input type="password" name="pw"><input type="password" name="pw2"><input type="file" name="resume"><button type="submit">Submit</button></form>`;

    await okAsync('account password: a plain "Submit" is never pressed on its own; the message says how to name it', async () => {
      const tab = await context.newPage();
      await tab.goto(`https://localhost:${jobPort}/`);
      await tab.setContent(signUp);
      const before = job.posts.length;
      const res = await typePassword([tab], { hosts: ['localhost'], password: PW, email, settle: 100 });
      assert.equal(res.ok, false);
      assert.match(res.message, /its buttons: "Submit"\).*--press "<its words>"/);
      assert.equal(job.posts.length, before);
      assert.deepEqual(await tab.locator('input[type=password]').evaluateAll(b => b.map(e => e.value)), ['', '']);
      await tab.close();
    });

    await okAsync('account password: --press "Submit" on a sign-up presses it, both boxes typed', async () => {
      const tab = await context.newPage();
      await tab.goto(`https://localhost:${jobPort}/`);
      await tab.setContent(signUp.replace('action="/login"', `action="https://localhost:${jobPort}/login"`));
      const before = job.posts.length;
      const res = await typePassword([tab], { hosts: ['localhost'], password: PW, email, settle: 500, press: 'submit' });
      assert.equal(res.ok, true, res.message);
      assert.match(res.message, /2 of 2 box\(es\) and "Submit" pressed/);
      assert.equal(job.posts.length, before + 1);
      assert.equal(job.posts.at(-1).get('pw2'), PW);
      await tab.close();
    });

    // iCIMS's Submit Profile (October 30): the press opens an hCaptcha and the profile stays on screen.
    await okAsync('account password: a robot check after the press keeps the password in the boxes', async () => {
      const tab = await context.newPage();
      await tab.goto(`https://localhost:${jobPort}/`);
      await tab.setContent(`<form onsubmit="event.preventDefault()"><input type="email" name="email"><input type="password" name="pw"><input type="password" name="pw2"><button type="button" onclick="const f = document.createElement('iframe'); f.src = '/hcaptcha.com/challenge'; f.style.cssText = 'position:fixed;left:10px;top:10px;width:400px;height:580px'; document.body.append(f)">Submit Profile</button></form>`);
      const res = await typePassword([tab], { hosts: ['localhost'], password: PW, email, settle: 300, press: 'Submit Profile' });
      assert.equal(res.ok, false);
      assert.equal(res.robot, true);
      assert.match(res.message, /"Submit Profile" pressed; a robot check came up.*form\.mjs ask <#> robot/);
      assert.ok(!res.message.includes(PW));
      assert.deepEqual(await tab.locator('input[type=password]').evaluateAll(b => b.map(e => e.value)), [PW, PW]);
      await tab.close();
    });

    await okAsync('account password: a closed robot check is no robot check: a refusal still clears the boxes', async () => {
      const tab = await context.newPage();
      await tab.goto(`https://localhost:${refusePort}/`);
      await tab.evaluate(() => { const f = document.createElement('iframe'); f.src = '/hcaptcha.com/challenge'; f.style.cssText = 'position:absolute;left:10px;top:-10000px;width:400px;height:580px;visibility:hidden'; document.body.append(f); });
      const res = await typePassword([tab], { hosts: ['localhost'], password: PW, email, settle: 500 });
      assert.equal(res.ok, false);
      assert.ok(!res.robot);
      assert.match(res.message, /refused: .*Wrong email or password/);
      await tab.close();
    });

    await okAsync('account password: --press with words no button has presses nothing and lists the buttons', async () => {
      const tab = await context.newPage();
      await tab.goto(`https://localhost:${jobPort}/`);
      await tab.setContent(signUp);
      const before = job.posts.length;
      const res = await typePassword([tab], { hosts: ['localhost'], password: PW, email, settle: 100, press: 'Register' });
      assert.equal(res.ok, false);
      assert.match(res.message, /no button "Register" .*its buttons: "Submit"/);
      assert.equal(job.posts.length, before);
      await tab.close();
    });

    // November 1: iCIMS's sign-in redirected slowly (#690); Workday's Create Account said to verify the email (#837).
    const slowSignIn = (ms, after) => `<form><input type="email" name="email"><input type="password" name="pw"><button type="button"
      onclick="setTimeout(() => { document.body.innerHTML = ${JSON.stringify(after).replace(/"/g, '&quot;')}; }, ${ms})">Sign In</button></form>`;
    await okAsync('account password: a sign-in that moves on late is waited for, not read as refused (iCIMS)', async () => {
      const tab = await context.newPage();
      await tab.goto(`https://localhost:${jobPort}/`);
      await tab.setContent(slowSignIn(4000, '<h1>Candidate profile</h1>'));
      const res = await typePassword([tab], { hosts: ['localhost'], password: PW, email, settle: 500 });
      assert.equal(res.ok, true, res.message);
      await tab.close();
    });
    await okAsync('account password: "please verify your account" is the step gone through, the boxes emptied (Workday)', async () => {
      const tab = await context.newPage();
      await tab.goto(`https://localhost:${jobPort}/`);
      await tab.setContent(slowSignIn(100, '<div role="alert">An email has been sent to you. Please verify your account.</div><form><input type="email"><input type="password"><button type="button">Sign In</button></form>'));
      const res = await typePassword([tab], { hosts: ['localhost'], password: PW, email, settle: 500 });
      assert.equal(res.ok, true, res.message);
      assert.match(res.message, /the page says "An email has been sent to you\. Please verify your account\."\. A mail to verify: account\.mjs mail <#>/);
      assert.ok(!res.message.includes(PW));
      await tab.close();
    });
  } finally {
    await browser.close();
    for (const s of [job.server, other.server, refusing.server, made.server]) { s.closeAllConnections?.(); s.close(); }
  }
}
