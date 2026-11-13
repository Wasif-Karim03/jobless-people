#!/usr/bin/env node
// What the Morrow agent can't do itself at a job site's account step (modes/morrow.md, Apply): type his
// one apply password, read the site's mail, and note the account. The password comes from the macOS
// Keychain and goes straight into the page; it is never printed, logged, or written to disk, and the
// form's own sign-in button is pressed here, so no snapshot the agent takes shows it typed.
//
// One-time setup: the first run asks for the password in a hidden macOS dialog (twice) and stores it
// in the Keychain; --set replaces it. You run --set; the agent runs the job-number commands.
//
//   node scripts/apply/account.mjs password <#> [--press "<words>"]   on the job site's tab with a password box:
//       every password box typed, an empty email box given his email, then the form's own Sign in / Create
//       account / Next pressed, or the button the agent names with --press (a sign-up whose button says
//       Submit). A refused sign-in clears the boxes and prints the site's words (exit 2); a robot check
//       that comes up after the press leaves them typed and says so (exit 2).
//   node scripts/apply/account.mjs mail <#> [seconds]   his mail since the job's form was opened, every one with its
//       words and links, as soon as a new one comes (60 s, at most 120); the agent picks the site's
//   node scripts/apply/account.mjs made <#> created|signed-in|verify-email|code   the account, on file
//   node scripts/apply/account.mjs --set            store (or replace) the password (his, interactive)

import { assertApplicationAutomation } from '../../lib/shared/workflow-policy.mjs';
import { execFileSync } from 'child_process';
import { existsSync, readFileSync, realpathSync, writeFileSync } from 'fs';
import { join } from 'path';
import { fileURLToPath } from 'url';
import { connect, disconnect, targetId } from '../../lib/apply/browser.mjs';
import { loadProfile } from '../../lib/apply/answers.mjs';
import { fieldErrors, siteFor } from '../../lib/apply/sites.mjs';
import { typeInto } from '../../lib/apply/fill.mjs';
import { ROOT, resolveJob } from '../../lib/apply/jobs.mjs';
import { isMainModule } from '../../lib/shared/is-main-module.mjs';
import { writeRun } from '../../lib/apply/kept.mjs';
import { localDay, paths } from '../../lib/root.mjs';
import { waitForMail, mailLines, mailSince } from '../../lib/apply/mail-wait.mjs';
import { robotState } from '../../lib/apply/robot.mjs';

export const SUBS = ['password', 'mail', 'made'];
const SERVICE = 'career-ops-apply'; // the Keychain name the saved passwords already live under
const ACCOUNTS = paths(ROOT).accounts;
// This checkout's real folder, for the Terminal hint (the command runs from here).
const CHECKOUT = realpathSync(fileURLToPath(new URL('../..', import.meta.url)));
const pause = (ms) => new Promise(r => setTimeout(r, ms));

class Stop extends Error {}

// Sites with an account: host -> { first, last, result }. Hosts and dates only.
export function readAccounts(path = ACCOUNTS) {
  const map = new Map();
  if (!existsSync(path)) return map;
  for (const line of readFileSync(path, 'utf8').split('\n').slice(1)) {
    const [host, first, last, result] = line.split('\t');
    if (host) map.set(host, { first, last, result });
  }
  return map;
}
export function writeAccounts(map, path = ACCOUNTS) {
  const rows = [...map].sort(([a], [b]) => a.localeCompare(b)).map(([h, v]) => [h, v.first, v.last, v.result].join('\t'));
  writeFileSync(path, ['host\tfirst\tlast\tresult', ...rows].join('\n') + '\n');
}

function readPassword(account) {
  try {
    return execFileSync('security', ['find-generic-password', '-s', SERVICE, '-a', account, '-w'], { stdio: ['ignore', 'pipe', 'ignore'] }).toString().replace(/\n$/, '');
  } catch {
    return null;
  }
}

// A hidden-answer dialog, so the value never touches the terminal, argv or a file.
function ask(prompt) {
  const script = `display dialog ${JSON.stringify(prompt)} default answer "" with hidden answer with title "career-ops apply password"\ntext returned of result`;
  try { return execFileSync('osascript', ['-'], { input: script, stdio: ['pipe', 'pipe', 'pipe'] }).toString().replace(/\n$/, ''); }
  catch (err) {
    if (/-128/.test(String(err.stderr || ''))) return null; // Cancel
    console.log(`The password dialog could not open here. Run this in Terminal instead:\n  cd ${JSON.stringify(CHECKOUT)} && node scripts/apply/account.mjs --set`);
    process.exit(1);
  }
}

export function passwordProblem(pw) {
  if (pw.length < 10) return 'use at least 10 characters';
  if (!/[a-z]/.test(pw) || !/[A-Z]/.test(pw) || !/\d/.test(pw) || !/[^A-Za-z0-9]/.test(pw)) return 'mix upper and lower case, a digit and a symbol';
  if (/["\\\s]/.test(pw)) return 'leave out quotes, backslashes and spaces';
  return null;
}

function setPassword(account) {
  for (let tries = 0; tries < 3; tries++) {
    const pw = ask(`One password for every job-site account (${account}). 10+ characters with upper and lower case, a digit and a symbol.`);
    if (pw == null) return false;
    const problem = passwordProblem(pw);
    if (problem) { console.log(`Not stored: ${problem}.`); continue; }
    if (ask('Type it again to confirm.') !== pw) { console.log('Not stored: the two entries differ.'); continue; }
    // Through stdin, not argv, so no process listing ever shows it.
    execFileSync('security', ['-i'], { input: `add-generic-password -U -s ${SERVICE} -a "${account}" -w "${pw}"\n`, stdio: ['pipe', 'ignore', 'ignore'] });
    if (readPassword(account) !== pw) { console.log('Keychain did not take it; try again.'); continue; }
    console.log(`Stored in Keychain (service ${SERVICE}, account ${account}). Write it down somewhere safe too: job sites will ask for it at sign-in.`);
    return true;
  }
  return false;
}

// An error's first line, the password cut out wherever it appears (2026-10-22).
export function errorLine(err, secret) {
  let line = String(err?.message || err).split('\n')[0];
  if (secret) line = line.split(secret).join('[apply password]');
  return line.slice(0, 160);
}

// Same site: same registrable domain, or the same ATS family. A link must be https.
const FAMILIES = [
  ['myworkdayjobs.com', 'myworkday.com', 'workday.com'], ['icims.com'], ['oraclecloud.com'], ['taleo.net'],
  ['ultipro.com', 'ukg.com', 'ukg.net'], ['dayforcehcm.com'], ['avature.net'], ['successfactors.com', 'sapsf.com'],
];
const inDomain = (h, d) => h === d || h.endsWith('.' + d);
const SECOND_LEVEL = new Set(['co', 'com', 'org', 'net', 'gov', 'edu', 'ac', 'or', 'ne', 'go']);
function registrable(host) {
  if (/^[\d.]+$/.test(host) || host.includes(':')) return host; // an address is its own site
  const p = host.split('.');
  const n = p.length >= 3 && p.at(-1).length === 2 && SECOND_LEVEL.has(p.at(-2)) ? 3 : 2;
  return p.slice(-n).join('.');
}
export function sameSite(jobHost, link) {
  let host = String(link || '').toLowerCase();
  if (host.includes('/') || host.includes(':')) {
    let u;
    try { u = new URL(link); } catch { return false; }
    if (u.protocol !== 'https:') return false;
    host = u.hostname.toLowerCase();
  }
  const job = String(jobHost || '').toLowerCase();
  if (!host || !job) return false;
  if (FAMILIES.some(f => f.some(d => inDomain(job, d)) && f.some(d => inDomain(host, d)))) return true;
  return registrable(job) === registrable(host);
}

export const hostOf = (url) => { try { return new URL(url).hostname; } catch { return null; } };

// Which open tab is the job's: the run's own page, else one on that site carrying the job's id
// (two jobs on one site each keep their tab, 2026-10-22), else the newest
// on the site. An index into urls, or -1.
export function pickJobTab(urls, pageUrl, marker) {
  const host = hostOf(pageUrl);
  const order = urls.map((_, i) => i).reverse();
  const onHost = (i) => hostOf(urls[i]) === host;
  return order.find(i => urls[i] === pageUrl) ?? (marker ? order.find(i => onHost(i) && urls[i].includes(marker)) : undefined) ?? order.find(onHost) ?? -1;
}

export const formUrlOf = (job) => siteFor(job.ats).formUrl(job.url);
export function markerOf(job) {
  const site = siteFor(job.ats);
  const m = site.marker(site.formUrl(job.url));
  return m && m !== job.url ? m : null;
}

// The job's tab: the one begin opened (by its id, wherever it has gone since), else pickJobTab's.
export async function findJobTab(context, run, job) {
  const pages = context.pages();
  if (run.tabId) for (const p of pages) if ((await targetId(context, p)) === run.tabId) return p;
  return pages[pickJobTab(pages.map(p => p.url()), run.pageUrl || formUrlOf(job), markerOf(job))] || null;
}

// Typed so a site's own key handlers see it: the form filler's typeInto (lib/apply/fill.mjs), shared.
export { typeInto };

// The account form's own button, by its words. A plain "Submit" is pressed only when the agent names it
// (--press): whether that page is the account step or the application is the agent's call, not a guess here.
const ACCOUNT_BUTTON = /^(sign ?in|log ?in|sign ?up|create( an| my| your)? account|create|register|next|continue|verify)$/i;
const APPLICATION_BUTTON = /application|\bapply\b|\bsend\b/i;
const DONE_WORDS = /\b(email has been sent|verify your (account|email)|check your (email|inbox)|password has been (reset|changed|updated)|account (has been )?created)\b/i;
const RESET = 'an account made earlier under another password. Reset it: the site\'s Forgot password with the email on file, its link by account.mjs mail <#>, then account.mjs password <#> --press "<the reset button>" on the page the link opens, then sign in';

// The buttons by the first visible password box, in its form (else the page).
// press: the index of the one to mark (data-morrow-press) for the click, or -1.
function accountForm(press) {
  const shown = (el) => { const r = el.getBoundingClientRect(); const st = getComputedStyle(el); return r.width > 0 && r.height > 0 && st.visibility !== 'hidden' && st.display !== 'none'; };
  document.querySelectorAll('[data-morrow-press]').forEach(e => e.removeAttribute('data-morrow-press'));
  const box = [...document.querySelectorAll('input[type=password]')].find(shown);
  if (!box) return null;
  const form = box.closest('form');
  const scope = form || document;
  const words = (el) => String(el.innerText || el.value || el.getAttribute('aria-label') || '').replace(/\s+/g, ' ').replace(/[>›»→]+\s*$/, '').trim();
  const buttons = [...scope.querySelectorAll('button, input[type=submit], input[type=button], [role=button]')].filter(shown);
  if (press >= 0 && buttons[press]) buttons[press].setAttribute('data-morrow-press', '1');
  return { buttons: buttons.map(words), form: !!form };
}

// The page's words after a refused sign-in: its field errors and alerts.
async function refusalWords(frame) {
  const errors = await fieldErrors(frame).catch(() => []);
  return errors.join(' / ').slice(0, 300) || 'the page shows the sign-in again';
}

// password: on the newest tab of one of the job's sites that shows a password box. Never another site.
// pages: the browser's tabs; hosts: the job's own hosts; press: the button's words, named by the agent.
// Returns { ok, message }; the message never holds the password.
export async function typePassword(pages, { hosts, password, email, settle = 3000, slow = 15000, press = null }) {
  const ours = (url) => { const h = hostOf(url); return !!h && hosts.some(j => j && sameSite(j, url)); };
  let page = null, frame = null;
  for (const p of [...pages].reverse()) {
    if (!ours(p.url())) continue;
    for (const f of p.frames()) {
      if (!ours(f.url())) continue;
      if (await f.locator('input[type=password]:visible').count().catch(() => 0)) { page = p; frame = f; break; }
    }
    if (page) break;
  }
  if (!page) return { ok: false, message: `no tab on ${hosts.filter(Boolean).join(' or ')} shows a password box; open the sign-in or sign-up page first` };
  const host = hostOf(page.url());
  try {
    const found = await frame.evaluate(accountForm, -1);
    const boxes = frame.locator('input[type=password]:visible');
    const n = await boxes.count();
    let typed = 0;
    for (let i = 0; i < n; i++) if (await typeInto(boxes.nth(i), password).catch(() => false)) typed++;
    const emailBox = frame.locator('input[type=email]:visible, [data-automation-id="email"]:visible, input[name*="email" i]:visible, input[id*="email" i]:visible, input[autocomplete="username"]:visible').first();
    if (email && (await emailBox.count().catch(() => 0)) && !(await emailBox.inputValue().catch(() => 'x')).trim()) await emailBox.fill(email).catch(() => {});
    // The button: the one the agent named, else the first whose words are an account step's. Never one that names the application.
    const buttons = found?.buttons || [];
    const label = press
      ? buttons.find(l => l.toLowerCase() === String(press).trim().toLowerCase() && !APPLICATION_BUTTON.test(l)) || null
      : buttons.find(l => ACCOUNT_BUTTON.test(l) && !APPLICATION_BUTTON.test(l)) || null;
    const clear = async () => { for (let i = 0; i < n; i++) await boxes.nth(i).fill('').catch(() => {}); };
    if (!label && (press || !found?.form || buttons.length)) {
      await clear();
      const its = buttons.length ? ` (its buttons: ${buttons.map(l => `"${l}"`).join(', ')})` : '';
      const named = press ? `no button "${press}" that is no application's by the password box` : 'no sign-in or create-account button by the password box';
      return { ok: false, host, message: `${host}: ${named}${its}; the boxes are left empty. A sign-up or sign-in whose button has other words: account.mjs password <#> --press "<its words>". Where the page can't go on: form.mjs ask <#> stuck "<where>"` };
    }
    if (label) {
      await frame.evaluate(accountForm, found.buttons.indexOf(label));
      const button = frame.locator('[data-morrow-press]').first();
      // Workday lays a click filter over its button: the click lands on the filter, as a person's does.
      await button.click({ timeout: 5000 }).catch(() => button.click({ force: true, timeout: 5000 }));
    } else {
      await frame.evaluate(() => { const box = [...document.querySelectorAll('input[type=password]')].find(e => e.getBoundingClientRect().width > 0); box?.closest('form')?.requestSubmit(); });
    }
    const pressed = label ? `"${label}" pressed` : 'its form sent';
    await pause(settle);
    await page.waitForLoadState('load', { timeout: 10000 }).catch(() => {});
    // A slow sign-in moves on late: while a box still holds the password, the address stays and no error shows,
    // it is waited for, up to `slow` (November 1: iCIMS's redirect read as refused, #690).
    for (const t0 = Date.now(), from = page.url(); Date.now() - t0 < slow; await pause(500)) {
      if (page.url() !== from) { await page.waitForLoadState('load', { timeout: 10000 }).catch(() => {}); break; }
      const box = frame.locator('input[type=password]:visible');
      const held = await box.first().inputValue({ timeout: 500 }).catch(() => '');
      if (!held || (await refusalWords(frame)) !== 'the page shows the sign-in again') break;
    }
    // A robot check the press brought up is no refusal: the boxes keep the password, so the form goes on once
    // he solves it (October 30: iCIMS's Submit Profile opened an hCaptcha, the boxes were emptied, and each
    // solve sent the profile with no password, round after round).
    if ((await robotState(page)) === 'open') {
      return { ok: false, robot: true, host, message: `${host}: password typed into ${typed} of ${n} box(es) and ${pressed}; a robot check came up, and the boxes keep the password so the page goes on once it is solved. If this run began with their "did" on a robot check, they are at the screen: form.mjs robot <#> --wait; else: form.mjs ask <#> robot "<where>"` };
    }
    // Refused: a password box still holds it (the page didn't go on), or shows errors beside an empty one. Either,
    // and a create that comes back to a sign-in with no word, can be an account made earlier under another
    // password; its reset is the agent's to do (November 1: a Workday form stuck on it).
    let back = false;
    for (const f of page.frames()) {
      const left = f.locator('input[type=password]:visible');
      const count = await left.count().catch(() => 0);
      if (!count) continue;
      let held = false;
      for (let i = 0; i < count; i++) if ((await left.nth(i).inputValue().catch(() => '')) !== '') held = true;
      const words = await refusalWords(f);
      // A word that the step went through is no refusal: Workday's "An email has been sent to you. Please verify
      // your account." and "Password has been reset." (#837, #1186, November 1).
      if (DONE_WORDS.test(words)) {
        for (let i = 0; i < count; i++) await left.nth(i).fill('').catch(() => {});
        return { ok: true, host, message: `${host}: password typed into ${typed} of ${n} box(es) and ${pressed}; the page says "${words}". A mail to verify: account.mjs mail <#>; then sign in: account.mjs password <#>` };
      }
      if (held || words !== 'the page shows the sign-in again') {
        for (let i = 0; i < count; i++) await left.nth(i).fill('').catch(() => {});
        return { ok: false, host, message: `${host}: password typed into ${typed} of ${n} box(es) and ${pressed}; refused: ${words}. Refused with the right email: ${RESET}` };
      }
      back = true;
    }
    if (back && /create|regist|sign ?up/i.test(label || '')) {
      return { ok: false, host, message: `${host}: password typed into ${typed} of ${n} box(es) and ${pressed}, and the page came back to a sign-in with no word: the account may be there already. Sign in: account.mjs password <#>; refused there: ${RESET}` };
    }
    return { ok: typed === n, host, message: `${host}: password typed into ${typed} of ${n} box(es) and ${pressed}` };
  } catch (err) {
    return { ok: false, host, message: `${host}: the page changed under the helper (${errorLine(err, password)}); look at it` };
  }
}

const runPath = (num) => join(paths(ROOT).job(num), 'run.json');
function readRun(num) {
  if (!existsSync(runPath(num))) return { key: String(num), num: Number(num), events: [] };
  return JSON.parse(readFileSync(runPath(num), 'utf8'));
}

// made <#> <state>: the account on file (data/accounts.tsv) and an account event on the job.
export const MADE = { created: 'created', 'signed-in': 'ok', 'verify-email': 'verify-email', code: 'code' };
export function made(num, state, { now = new Date(), path = ACCOUNTS } = {}) {
  if (!MADE[state]) throw new Stop(`usage: account.mjs made <#> ${Object.keys(MADE).join('|')}`);
  const run = readRun(num);
  let job = null;
  try { job = resolveJob(String(num)); } catch { /* no such job: the run's page alone */ }
  const host = run.accountHost || hostOf(run.pageUrl) || (job ? hostOf(formUrlOf(job)) : null);
  if (!host) throw new Stop(`#${num}: no site for this job yet; open the form first (form.mjs begin ${num})`);
  const today = localDay(now);
  const accounts = readAccounts(path);
  accounts.set(host, { first: accounts.get(host)?.first || today, last: today, result: MADE[state] });
  writeAccounts(accounts, path);
  (run.events ||= []).push({ type: 'account', at: now.toISOString(), host, state: MADE[state] });
  writeRun(run, ROOT);
  return host;
}

async function main() {
  assertApplicationAutomation(ROOT);
  const args = process.argv.slice(2);
  const email = () => loadProfile().email;
  if (args[0] === '--set') {
    if (!setPassword(email())) { console.log('No password stored. Run this again when ready.'); process.exit(1); }
    return;
  }
  const [sub, ref, ...rest] = args;
  if (!SUBS.includes(sub) || !/^#?\d+$/.test(String(ref || ''))) { console.log(`usage: account.mjs ${SUBS.join('|')} <#> ...  (--set is yours)`); process.exit(2); }
  const num = ref.replace(/^#/, '');
  if (sub === 'made') {
    const host = made(num, rest[0]);
    return console.log(`#${num} ${host}: ${rest[0]}, on file`);
  }
  let job = null;
  try { job = resolveJob(num); } catch { /* no such job: the site's address alone */ }
  if (sub === 'mail') {
    // A piece can't sleep, and a verification email can take minutes (#755, October 28); the companion reads it.
    const seconds = Math.min(Math.max(Math.round(Number(rest[0])) || 60, 1), 120);
    const result = await waitForMail(num, seconds, { since: mailSince(readRun(num)) });
    return console.log(mailLines(num, result, seconds).join('\n'));
  }
  if (!job) throw new Stop(`#${num}: no such job`);
  const password = readPassword(email());
  if (!password) { console.log('No apply password is stored. You run: node scripts/apply/account.mjs --set'); process.exit(2); }
  const run = readRun(num);
  const { browser, context } = await connect();
  try {
    const tab = await findJobTab(context, run, job).catch(() => null);
    const hosts = [...new Set([hostOf(formUrlOf(job)), hostOf(run.pageUrl), tab ? hostOf(tab.url()) : null].filter(Boolean))];
    const at = rest.indexOf('--press');
    const press = at >= 0 ? rest[at + 1] || null : null;
    const res = await typePassword(context.pages(), { hosts, password, email: email(), press });
    if (res.host) { const now = readRun(num); now.accountHost = res.host; writeRun(now, ROOT); }
    console.log(`#${num} ${res.message.split(password).join('[apply password]')}`.replaceAll('<#>', num));
    if (!res.ok) process.exitCode = 2;
  } finally {
    await disconnect(browser);
  }
}

if (isMainModule(import.meta.url)) {
  main().catch((err) => {
    console.log((err instanceof Stop || err.code === 'packets_only') ? err.message : 'account helper failed (details withheld so no value can leak); is the apply browser up?');
    process.exit((err instanceof Stop || err.code === 'packets_only') ? 2 : 1);
  });
}
