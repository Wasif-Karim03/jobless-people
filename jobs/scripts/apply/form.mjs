#!/usr/bin/env node
// Morrow's helpers for one job (modes/morrow.md, Apply): the agent works the page itself through the
// browser tools; these open the job's form, print what is on file, keep the record his phone reads, the
// asks and stops, and read what the site did after the submit control was pressed.
//
//   node scripts/apply/form.mjs begin <#> [--here]   the job's form in its own tab (every other tab closed),
//                                                   the brief, this site's notes, earlier runs, the commands
//                                                   (--here: the tab as it stands)
//   node scripts/apply/form.mjs brief <#> [cv]       what is on file about him (begin prints it, his CV aside); cv: his CV
//   node scripts/apply/form.mjs page <#>             this page's controls, one JSON line each (lib/apply/scan.mjs)
//   node scripts/apply/form.mjs fill <#> '<json>' [--press <id>]   the agent's answers put on the page by label and read
//       back, [{label | id, value, source, unsure}]; what took is recorded as this page's questions (lib/apply/fill.mjs);
//       --press: when all took, that step button pressed (never the submit control) and the next page printed
//   node scripts/apply/form.mjs press <#> <id>       any control page printed pressed (never the submit control), the page
//                                                   waited for and printed, an open list's options with it
//   node scripts/apply/form.mjs replay <#>           a Send on a form opened afresh: each recorded page's answers put back
//                                                   (his sent ones first) and its step button pressed, to where a page differs
//   node scripts/apply/form.mjs record <#> '<json>' [--url <url>]   this page's questions, as the page holds them:
//       [{label, value, source, unsure, kind, options, required, why}]
//   node scripts/apply/form.mjs drop <#> "<label>" … a recorded row that is no question of the application
//   node scripts/apply/form.mjs finish <#>           at the submit control: the record becomes his sheet
//   node scripts/apply/form.mjs stop <#> closed|no-form|other "<why>"
//   node scripts/apply/form.mjs ask <#> allow|robot|stuck "<words>"   what only he can do; then end the run
//   node scripts/apply/form.mjs robot <#> [--wait]   the robot check on the tab: none, open, passed or waiting;
//                                                   --wait: he is at the screen, so wait while it is his (100 s a call)
//   node scripts/apply/form.mjs ask <#> answer '<json>'   required questions nothing on file answers:
//       [{label, kind, options, required, context, proposed, why}]
//   node scripts/apply/form.mjs note <#> "<line>" [--ats]   a lesson about this site for the next run
//   node scripts/apply/form.mjs gap <#> "<what>"     a helper got something wrong (for its maker)
//   node scripts/apply/form.mjs grant <#>            his Send still stands (exit 0), or not (exit 2)
//   node scripts/apply/form.mjs outcome <#> --sent "<its words>" | --refused "<its words>" | --unclear "<what you see>"
//                                                   what the page says after the press, as the agent read it
//   node scripts/apply/form.mjs use <#> <url> [note]  apply at this address (the employer's own posting)
//
// Exit 0 done, 2 refused or stopped (the message says why), 1 broke.

import { assertApplicationAutomation } from '../../lib/shared/workflow-policy.mjs';
import { existsSync, readFileSync, appendFileSync, mkdirSync } from 'fs';
import { join, dirname } from 'path';
import { connect, disconnect, targetId, CDP_PORT } from '../../lib/apply/browser.mjs';
import { ROOT, resolveJob, setApplyUrl, samePosting } from '../../lib/apply/jobs.mjs';
import { validateSendGrant } from '../../lib/apply/send-authorization.mjs';
import { sheetOf } from '../../lib/apply/sheet.mjs';
import { writeRun, sameQuestion } from '../../lib/apply/kept.mjs';
import { briefOf, cvOf, filesOf } from '../../lib/apply/brief.mjs';
import { beginAgent, recordPage, finishAgent, refinishAgent, stopAgent, missingOptions, clean, STOPS, SOURCES } from '../../lib/apply/record.mjs';
import { formFrame } from '../../lib/apply/sites.mjs';
import { robotState, waitRobot, ROBOT_WORDS } from '../../lib/apply/robot.mjs';
import { readPage } from '../../lib/apply/scan.mjs';
import { fillPage, recordKind } from '../../lib/apply/fill.mjs';
import { pressStep, forwardButton, settledFrame, FORWARD_WORDS } from '../../lib/apply/press.mjs';
import { replayForm } from '../../lib/apply/replay.mjs';
import { findJobTab, formUrlOf, hostOf, readAccounts, sameSite } from './account.mjs';
import { isMainModule } from '../../lib/shared/is-main-module.mjs';
import { addStep, finishSteps, setAsk, readGrant, removeGrant, askQuestions, openNotes } from '../../lib/jobs/store.mjs';
import { allowedByRule } from '../../lib/jobs/your-answers.mjs';
import { settleOutcome, warmForm, clicksUnder, clock } from '../../lib/jobs/submit.mjs';
import { siteOf } from '../../lib/jobs/site.mjs';
import { rejectPrivateOrInvalid, validateUrlSecurity } from '../../lib/hunt/liveness-browser.mjs';
import { paths } from '../../lib/root.mjs';
import { setStatus } from '../../lib/store/write.mjs';

export const SUBS = ['begin', 'brief', 'page', 'fill', 'press', 'replay', 'record', 'drop', 'finish', 'stop', 'ask', 'robot', 'gap', 'note', 'grant', 'outcome', 'use'];
const GAPS = join(paths(ROOT).morrow, 'gaps.md');
const SITE_NOTES = paths(ROOT).sites;
const runPath = (num) => join(paths(ROOT).job(num), 'run.json');

class Stop extends Error {}

function readRun(job) {
  if (existsSync(runPath(job.num))) return JSON.parse(readFileSync(runPath(job.num), 'utf8'));
  return { key: String(job.num), num: job.num, company: job.company, role: job.role, url: job.url, ats: job.ats, events: [] };
}
const saveRun = (run) => writeRun(run, ROOT);

// What it did, in plain words, kept on the job (the phone's What it did).
const step = (run, words, command, state = 'done') => addStep((run.morrow ||= {}), { words, command, state });
const norm = (s) => String(s || '').toLowerCase().replace(/\s+/g, ' ').trim();
const today = () => new Date().toLocaleDateString('en-CA');

function parseJson(text, what) {
  try {
    const v = JSON.parse(text);
    if (!Array.isArray(v)) throw new Error('not a list');
    return v;
  } catch (err) { throw new Stop(`${what} must be a JSON list (${err.message})`); }
}

// The job is Morrow's from here (v8). A fresh Prepare starts the job over; going back to the open
// form after he answered an ask (--here), a Fix or a Send keeps its notes, steps and what he cleared.
// A second begin in one run (runId: the companion's MORROW_RUN) goes on with what the first began
// (October 28, #834: it set his phone's steps back from 7 to 1).
export const startsOver = (run, piece, here, runId) => piece === 'prepare' && !here && !(runId && run.morrow?.run === runId);

export function beginMorrow(run, job, here, piece = process.env.MORROW_PIECE || 'prepare', { reopened = false, runId = process.env.MORROW_RUN || null } = {}) {
  const m = (run.morrow ||= {});
  const again = !!runId && m.run === runId;
  const fresh = startsOver(run, piece, here, runId);
  m.v8 = true;
  m.piece = piece;
  if (runId) m.run = runId;
  if (fresh) for (const k of ['ask', 'confirmed', 'fixed', 'fixes', 'cleared', 'fixing']) delete m[k];
  m.steps = fresh ? [] : m.steps || [];
  step(run, reopened || again ? 'Opened the form again' : here ? 'Went back to the open form' : 'Opened the application form', `form.mjs begin ${job.num}`, 'now');
}

const ASK_SHAPE = '[{"label","kind","options","required","context","proposed","why"}]';

// ask <#> allow|robot|stuck "<words>": what only he can do; ask <#> answer '<json questions>': the
// required questions only he can answer, every one on the page in one ask. Nothing here touches a page.
function ask(run, job, rest) {
  const [kind, ...words] = rest;
  const text = words.join(' ').trim();
  if (!['allow', 'robot', 'stuck', 'answer'].includes(kind) || !text) throw new Stop(`usage: form.mjs ask <#> allow|robot|stuck "<words>", or ask <#> answer '${ASK_SHAPE}'`);
  const m = (run.morrow ||= {});
  if (kind === 'answer') {
    const questions = askQuestions(parseJson(text, 'ask answer'));
    if (!questions.length) throw new Stop(`ask answer needs its questions: ${ASK_SHAPE}`);
    const bare = questions.filter(q => !q.proposed).map(q => `"${q.label}"`);
    if (bare.length) throw new Stop(`every question goes to the person with your answer to it: ${bare.join(', ')} has no "proposed". ${ASK_SHAPE}`);
    const made = setAsk(m, job.num, 'answer', questions.map(q => q.label).join('; ').slice(0, 300), { site: siteOf(run.pageUrl || job.url, job.ats), questions });
    saveRun(run);
    return console.log(`#${job.num} asks the person to answer: ${made.words}. End your run now; their answers come back kept with the job (the brief marks them as theirs).`);
  }
  if (kind === 'allow') {
    if (allowedByRule(text)) return console.log(`#${job.num}: a rule of theirs allows "${text}": go on with it`);
    const no = (m.denied || []).find(d => norm(d.words) === norm(text));
    if (no) return console.log(`#${job.num}: they said no to "${text}"${no.instead ? `; do this instead: ${no.instead.replace(/\.+$/, '')}` : ''}. Go on without it where you can; where the form cannot go on without it: form.mjs ask ${job.num} stuck "<why>"`);
  }
  const made = setAsk(m, job.num, kind, text, { site: siteOf(run.pageUrl || job.url, job.ats) });
  saveRun(run);
  console.log(`#${job.num} asks (${made.kind}): ${made.words}. End your run now; Morrow starts a fresh one when they answer.`);
}

// gap <#> "<words>": a helper got something wrong. A note for its maker (data/morrow/gaps.md), never
// an ask: the job is not his for a helper's gap, and the agent goes on another way.
function gap(run, job, words) {
  if (!words) throw new Stop('usage: form.mjs gap <#> "<what the helper got wrong>"');
  mkdirSync(dirname(GAPS), { recursive: true });
  appendFileSync(GAPS, `- ${new Date().toISOString()} #${job.num} ${run.morrow?.piece || ''} ${run.pageUrl || job.url || ''}: ${words.replace(/\s+/g, ' ').trim()}\n`);
  console.log(`#${job.num}: noted for the helpers' maker. Go on another way.`);
}

// The site notes a host reads: its own file and each wider domain's (careers.acme.com, acme.com).
export function hostFiles(host) {
  const parts = String(host || '').toLowerCase().split('.').filter(Boolean);
  const out = [];
  for (let i = 0; i <= parts.length - 2; i++) out.push(`${parts.slice(i).join('.')}.md`);
  return out;
}

// note <#> "<line>" [--ats]: a lesson about this site, read by every later run here (data/sites/).
// One file per site: www. is no part of its name (www.acme.com.md was once written beside acme.com.md).
export function note(job, words, { ats = false, dir = SITE_NOTES, now = new Date() } = {}) {
  const line = String(words || '').replace(/\s+/g, ' ').trim();
  if (!line) throw new Stop('usage: form.mjs note <#> "<one line>" [--ats]');
  const name = ats ? (['other', 'linkedin', 'generic'].includes(job.ats) ? null : job.ats) : hostOf(formUrlOf(job))?.replace(/^www\./, '');
  if (!name) throw new Stop(`#${job.num}: no ATS name for this site; note it without --ats`);
  const file = join(dir, `${name}.md`);
  mkdirSync(dir, { recursive: true });
  appendFileSync(file, `${existsSync(file) ? '' : `# ${name}\n\n`}- ${now.toLocaleDateString('en-CA')} #${job.num}: ${line}\n`);
  return file;
}

// What later runs know about this site: the notes for its hosts and its ATS, and his account there.
export function siteBlock(job, hosts, { dir = SITE_NOTES, accounts = readAccounts() } = {}) {
  const names = [...new Set([...hosts.flatMap(hostFiles), ...(['other', 'linkedin'].includes(job.ats) ? [] : [`${job.ats}.md`])])];
  const notes = names.filter(n => existsSync(join(dir, n))).map(n => readFileSync(join(dir, n), 'utf8').trim());
  const acct = [...accounts].find(([h]) => hosts.some(x => x && (x === h || sameSite(x, h))));
  return [
    '## This site',
    ...(notes.length ? notes : ['(no notes yet)']),
    acct ? `Account on this site: yes, ${acct[0]} since ${acct[1].first} (last: ${acct[1].result} ${acct[1].last})` : 'Account on this site: none on file',
  ];
}

// The job's history a fresh run needs: the last steps, his open notes, the site's refusals, his answers to asks, his Allows.
export function earlierBlock(run, steps) {
  const m = run.morrow || {};
  const day = (at) => String(at || '').slice(0, 16).replace('T', ' ');
  const lines = [
    ...steps.slice(-15).map(s => `- ${day(s.at)} ${s.words}`),
    ...openNotes(m).map(n => `- Their note${n.label ? ` on "${n.label}"` : ''}: ${n.text}`),
    ...(run.refusals || []).slice(-4).map(r => `- ${day(r.at)} the site refused it: ${(r.errors || []).join(' / ')}`),
    ...(m.answered || []).map(a => `- ${day(a.at)} they answered: ${a.labels.join('; ')} (kept for this job, marked theirs)`),
    ...(m.denied || []).map(d => `- They said no to "${d.words}"${d.instead ? `; instead: ${d.instead}` : ''}`),
  ];
  return ['## Earlier on this job', ...(lines.length ? lines : ['(nothing yet)'])];
}

// His Allows not yet used: this run may press each named control once.
function allowsOf(run) {
  const m = run.morrow || {};
  const open = (m.allowed || []).filter(a => !a.used);
  for (const a of open) a.used = new Date().toISOString();
  return open.map(a => `They allowed, for this run only: "${a.words}". Press that one control once, then go on as before.`);
}

const COMMANDS = (n) => [
  '## Your commands',
  `node scripts/apply/form.mjs page ${n}              (this page: its step, alerts, controls (id, label, kind, value, options, the site's error) and buttons, each by the id you click it by)`,
  `node scripts/apply/form.mjs fill ${n} '[{"label":"<as page lists it>","value":"<your answer: a list's option by its words, a box yes|no, a file's path, a date MM/YYYY or MM/DD/YYYY>","source":"profile|learned|kept|consent|drafted|you","unsure":true}]'   (two under one label: "id" for "label"; types them, reads the page back, records what took; with --press <id> after it, when all took: presses that step button, never the submit control, and prints the next page)`,
  `node scripts/apply/form.mjs press ${n} <id>        (any control page printed, a list, a box, a link or a button: presses it, never the submit control, and prints the page, an open list's options with it)`,
  `node scripts/apply/form.mjs replay ${n}            (a Send on a form opened afresh: puts each recorded page back, their sent answers first, and presses its step button; stops where a page differs)`,
  `node scripts/apply/form.mjs record ${n} '[{"label":"<as the page shows it>","value":"<as the page holds it>","source":"profile|learned|kept|consent|drafted|you|form","kind":"text|textarea|select|radio|checkbox|date|file","options":["<every option>"],"required":true,"unsure":true}]'   (what you set yourself, or the site had filled)`,
  `node scripts/apply/form.mjs drop ${n} "<label>"    (a recorded row that is no question of the application: a sign-up box, a robot check)`,
  `node scripts/apply/form.mjs finish ${n}`,
  `node scripts/apply/form.mjs ask ${n} answer '[{"label":"…","kind":"…","options":[…],"required":true,"context":"<the question it follows, or its section>","proposed":"<your answer>","why":"<why nothing on file answers it>"}]'`,
  `node scripts/apply/form.mjs ask ${n} robot|stuck|allow "<words>"`,
  `node scripts/apply/form.mjs robot ${n} [--wait]   (the robot check on the tab; --wait: the person is at the screen, wait while they solve it, 100 s a call)`,
  `node scripts/apply/form.mjs stop ${n} closed|no-form|other "<why>"`,
  `node scripts/apply/form.mjs note ${n} "<a lesson about this site>" [--ats]`,
  `node scripts/apply/form.mjs gap ${n} "<what a helper got wrong>"`,
  `node scripts/apply/form.mjs grant ${n}            (a Send, right before the press)`,
  `node scripts/apply/form.mjs outcome ${n} --sent "<its words>" | --refused "<its words>" | --unclear "<what you see>"   (a Send: what the page says after the press)`,
  `node scripts/apply/form.mjs use ${n} <url>`,
  `node scripts/apply/account.mjs password ${n} [--press "<button words>"]     (last on a sign-in or sign-up page: types it and presses that page's button; --press names it, e.g. a sign-up's "Submit")`,
  `node scripts/apply/account.mjs mail ${n} [seconds]`,
  `node scripts/apply/account.mjs made ${n} created|signed-in|verify-email|code`,
];

const cdpUp = () => fetch(`http://127.0.0.1:${CDP_PORT}/json/version`, { signal: AbortSignal.timeout(1500) }).then(r => r.ok, () => false);

// The job's tab when the browser is up, else null; never starts the browser.
async function withJobTab(run, job, fn) {
  if (!(await cdpUp())) return fn(null, null);
  const { browser, context } = await connect();
  try {
    let page = await findJobTab(context, run, job).catch(() => null);
    const host = hostOf(formUrlOf(job));
    page ||= [...context.pages()].reverse().find(p => { const h = hostOf(p.url()); return h && sameSite(host, h); }) || null;
    return await fn(page, context);
  } finally { await disconnect(browser); }
}

// Where a begin that finds no tab opens the form: going back, where it was left on the form's own site; else its first page.
export const openAt = (run, formUrl, back) => (back && run.pageUrl && sameSite(hostOf(formUrl), run.pageUrl) ? run.pageUrl : formUrl);

async function begin(run, job, rest) {
  if (job.ats === 'linkedin') throw new Stop(`#${job.num}: the row points at LinkedIn. Find the employer's own posting, form.mjs use ${job.num} <url>, then begin again; none: form.mjs stop ${job.num} no-form "no employer posting"`);
  const piece = process.env.MORROW_PIECE || 'prepare';
  const send = piece === 'send';
  const here = rest.includes('--here');
  const steps = [...(run.morrow?.steps || [])];
  const formUrl = formUrlOf(job);
  // Only a Prepare's first begin starts the form over. A Fix, a Send and a Prepare after his answer go back to
  // the job's tab as it stands, else to where the form was left (#1758, October 29: a Send opened the posting);
  // the record stays, and a page recorded again updates it.
  const fresh = startsOver(run, piece, here, process.env.MORROW_RUN || null);
  const back = here || piece !== 'prepare';
  const { browser, context } = await connect();
  let state;
  let tabUrl;
  let robot = 'none';
  try {
    let page = back ? await findJobTab(context, run, job).catch(() => null) : null;
    const kept = !!page;
    const opened = kept ? null : openAt(run, formUrl, back);
    if (!kept) {
      page =(await findJobTab(context, run, job).catch(() => null)) || context.pages().find(p => p.url() === 'about:blank') || (await context.newPage());
      await page.goto(opened, { waitUntil: 'domcontentloaded', timeout: 60000 });
      await page.waitForLoadState('load', { timeout: 15000 }).catch(() => {});
      await settledFrame(page);
      run.formOpened = new Date().toISOString();
      if (fresh) beginAgent(run);
    }
    // One tab: the job's. The browser tools start on the first tab, so another job's form left open could take
    // a Send's press; what other runs left open goes (the live view is no tab of this browser).
    for (const p of context.pages()) if (p !== page) await p.close().catch(() => {});
    await page.bringToFront();
    run.tabId = await targetId(context, page);
    run.pageUrl = tabUrl = page.url();
    run.formAt = new Date().toISOString();
    const left = Math.round((Date.now() - Date.parse(run.agent?.finished || run.formAt)) / 60000);
    const where = kept ? (warmForm(run) ? `The job's tab is as the last run left it, filled and recorded ${left} min ago.` : 'The job\'s tab is as the last run left it.')
      : back ? `The job's tab was gone (a run on another job closes it), so the form opened ${opened === formUrl ? 'at its first page' : 'where it was left'}.` : null;
    state = send ? `${where} ${kept ? '' : `First form.mjs replay ${job.num}: it puts the recorded pages back with their sent answers and stops where a page differs. `}Check that their sent answers (below) are on the page and put back any that aren't, recording each page you change; then form.mjs grant ${job.num}, then press the control that submits.`
      : back ? `${where} Go on from there.`
      : fresh ? 'The form is open at its first page.' : 'The form is open at its first page again; what you recorded stays, and a page recorded again is updated.';
    if (back) robot = await robotState(page).catch(() => 'none');
    beginMorrow(run, job, back, piece, { reopened: !kept && back });
  } finally {
    await disconnect(browser);
  }
  const grant = send ? readGrant(job.num) : null;
  const allows = allowsOf(run);
  saveRun(run);
  console.log([
    `#${job.num} ${job.company}, ${job.role} (${job.ats})`,
    `form: ${formUrl}${tabUrl && tabUrl !== formUrl ? `\ntab now: ${tabUrl}` : ''}`,
    `report: ${job.report || 'none'}`,
    state,
    ...(robot !== 'none' ? [`On the page: ${ROBOT_WORDS[robot]}. Next: form.mjs robot ${job.num}`] : []),
    ...allows,
    '',
    briefOf(job, run, { cv: false }),
    '',
    ...siteBlock(job, [...new Set([hostOf(formUrl), hostOf(tabUrl)].filter(Boolean))]),
    '',
    ...earlierBlock(run, steps),
    ...(send ? ['', '## What they sent', grant ? `Their Send of ${clock(grant.at)}${clicksUnder(run, grant) ? `; the site has refused it ${clicksUnder(run, grant)} time(s) since` : ''}:` : 'No Send stands: do not press the submit control.',
      ...(grant?.answers || []).map(([label, value]) => `- ${label}: ${value === 'consent' ? '(their agreement: ticked)' : value}`)] : []),
    '',
    ...COMMANDS(job.num),
  ].join('\n'));
}

// record <#> '<json>' [--url <url>]: the agent's own record of a page, as the page holds it. In a Send, an
// answer that goes as the page holds it carries "why": the sheet keeps what he sent, the Applied page shows what went.
async function record(run, job, rest) {
  const flag = rest.indexOf('--url');
  const url = flag >= 0 ? rest[flag + 1] : null;
  const list = parseJson(rest.filter((_, i) => flag < 0 || (i !== flag && i !== flag + 1))[0] ?? '', 'record');
  // The tab's address, and the labels it shows: they tell which recorded page this is (lib/apply/record.mjs).
  const tab = await withJobTab(run, job, async (page) => (page ? { url: page.url(), labels: (await readPage(await formFrame(page)).catch(() => ({ fields: [] }))).fields.map(c => c.label) } : null)).catch(() => null);
  const where = url || tab?.url || run.pageUrl || null;
  const grant = readGrant(job.num);
  const warnings = [];
  const questions = list.filter(q => typeof q?.label === 'string' && q.label.trim()).map((q) => {
    if (!q.why) return q;
    const sent = (grant?.answers || []).find(([l]) => l === q.label) || (grant?.answers || []).find(([l]) => sameQuestion(l, q.label));
    if (!sent) { warnings.push(`"${q.label}" has a "why" but is not one of the answers they sent: recorded as the page holds it`); return q; }
    const holds = q.value == null ? '' : String(q.value);
    ((run.morrow ||= {}).accepted ||= {})[q.label] = { sent: sent[1], holds, why: String(q.why).trim(), at: new Date().toISOString() };
    step(run, `${q.label}: the form holds "${holds}" for your "${sent[1]}"; ${String(q.why).trim()}`, `form.mjs record ${job.num}`);
    return { ...q, value: sent[1] };
  });
  if (!questions.length) throw new Stop('record needs this page\'s questions: [{"label","value","source",…}]');
  const { n, page, again } = recordPage(run, where, questions, !url && tab?.labels.length ? tab.labels : null);
  step(run, `${again ? 'Updated' : 'Filled in'} page ${page} (${n} question${n === 1 ? '' : 's'})`, `form.mjs record ${job.num}`, 'now');
  saveRun(run);
  const bare = missingOptions(questions);
  if (bare.length) warnings.push(`${bare.length} choice question(s) without their options (${bare.map(l => `"${l}"`).join(', ')}): record the page again with each one's options`);
  const empty = questions.map(clean).filter(q => q.required && q.value == null && q.source !== 'you').map(q => `"${q.label}"`);
  if (empty.length) warnings.push(`required with no value: ${empty.join(', ')}. Answer each on the page, or put it in one ask answer`);
  console.log([`#${job.num}: page ${page}, ${n} question(s) recorded${again ? ' again (updated where they stand)' : ''}${where ? ` for ${where}` : ''}`, ...warnings.map(w => `! ${w}`)].join('\n'));
}

// The settled outcome carried out: the job is Applied in the store, his grant gone.
function carryOut(run, job, settled) {
  saveRun(run);
  if (settled.dropGrant) removeGrant(job.num);
  if (!settled.applied) return null;
  try {
    setStatus(ROOT, job.num, 'applied', { by: 'form.mjs outcome', note: `Applied in Morrow ${today()}` });
    return { status: { ok: true } };
  } catch (e) {
    return { status: { ok: false, error: String(e.message || e).split('\n')[0] } };
  }
}

const flagOf = (rest, name) => { const i = rest.indexOf(`--${name}`); return i >= 0 ? rest[i + 1] ?? null : null; };

// What the site did after their Send, as the agent read it on the page: no pattern decides it (a page reader
// once took a "Thank you for your interest" for a send, October 29).
async function outcome(run, job, rest) {
  const sent = flagOf(rest, 'sent');
  const refused = flagOf(rest, 'refused');
  const unclear = flagOf(rest, 'unclear');
  if (!sent && !refused && !unclear) {
    process.exitCode = 2;
    return console.log(`Read the page (and their mail), then say what the site did: outcome ${job.num} --sent "<its words>", --refused "<its words>" or --unclear "<what you see>".`);
  }
  const grant = readGrant(job.num);
  const settled = settleOutcome(run, job, unclear ? { state: 'unknown', evidence: unclear } : {}, grant, { sent, refused });
  const after = carryOut(run, job, settled);
  if (settled.state === 'submitted') return console.log(JSON.stringify({ state: 'submitted', words: settled.words, ...(after ? { after } : {}) }));
  process.exitCode = 2;
  if (settled.state === 'invalid') {
    return console.log(`#${job.num} not sent: the site refused it ("${refused}"). Fix that field from what is on file, record the page, press again (at most four times under one Send; the same words twice means another way).`);
  }
  console.log(`#${job.num} not known to be sent: ${settled.words}. Their Send stays. Where it needs the person (a robot check, a code): form.mjs ask ${job.num} robot "<where>", then end your run.`);
}

// A long value as its start and length (a cover letter printed whole on every page); fill reads back the full text.
const shortValue = (v, max = 120) => { const s = String(v ?? ''); return s.length > max ? `${s.slice(0, max)}… (${s.length} chars)` : s; };

const emptyControl = (c) => (c.kind === 'checkbox' ? !c.value : !String(c.value ?? '').trim());

// The page as the agent works it: where it is (the step, headings, the site's alerts, an open dialog or list), its
// controls, one JSON line each, to answer by label, and its buttons; each by the id it is clicked by.
export function pageLines(num, url, controls, view = null) {
  const v = view || {};
  const open = controls.filter(c => c.required && emptyControl(c));
  const head = `#${num} page ${url}: ${controls.length} control${controls.length === 1 ? '' : 's'}, ${open.length} required and empty${open.length ? ` (${open.map(c => `"${c.label}"`).join(', ')})` : ''}`;
  const ids = (xs) => xs.map(x => `${x.id} ${JSON.stringify(x.words)}${x.disabled ? ' (disabled)' : ''}`).join(', ');
  const around = [
    ...(v.step ? [`Step: ${v.step}`] : []),
    ...(v.headings?.length ? [`Headings: ${v.headings.map(h => JSON.stringify(h)).join(', ')}`] : []),
    ...(v.alerts || []).map(a => `Alert: ${JSON.stringify(a)}`),
    ...(v.dialog ? [`Dialog${v.dialog.name ? ` ${JSON.stringify(v.dialog.name)}` : ''}: ${JSON.stringify(v.dialog.text)}${v.dialog.buttons.length ? `; its buttons: ${ids(v.dialog.buttons)}` : ''}`] : []),
    ...(v.list ? [`Open list${v.list.label ? ` ${JSON.stringify(v.list.label)}` : ''}, ${v.list.total} option${v.list.total === 1 ? '' : 's'}: ${ids(v.list.options)}${v.list.total > v.list.options.length ? `, and ${v.list.total - v.list.options.length} more (type in its box to narrow it)` : ''}`] : []),
  ];
  const lines = controls.map(c => JSON.stringify({
    id: c.id, label: c.label, ...(v.sections?.[c.id] ? { section: v.sections[c.id] } : {}), kind: c.kind, ...(c.required ? { required: true } : {}), value: c.kind === 'checkbox' ? !!c.value : shortValue(c.value),
    ...(c.options?.length ? { options: c.options } : {}), ...(c.multiple ? { multiple: true } : {}), ...(c.error ? { error: c.error } : {}),
  }));
  // How to set them is said once, in begin's commands.
  const foot = controls.length ? []
    : [v.text ? `No controls here. The page says: ${JSON.stringify(v.text)}` : 'No controls here: a page still loading, a sign-in, or a page of buttons only.'];
  const click = controls.length || v.buttons?.length || v.list || v.dialog?.buttons.length
    ? [`Press any of them by its id: form.mjs press ${num} <id>`] : [];
  return [head, ...around, ...lines, ...(v.buttons?.length ? [`Buttons: ${ids(v.buttons)}`] : []), ...foot, ...click, ...nextLines(num, v, controls.length > 0)];
}

// The ready next command: this page's answers and its one forward button pressed, in one call (agents used printed
// ids 73% of the time and a mode line asking for one turn never, November 1). None with a dialog open or two forwards.
export function nextLines(num, view, answers = true) {
  const fwd = view?.dialog ? null : forwardButton(view);
  return fwd ? [`Next: form.mjs fill ${num} '${answers ? '[{"label":"…","value":"…","source":"…"}]' : '[]'}' --press ${fwd.id}   (${JSON.stringify(fwd.words)})`] : [];
}

// page <#>: this page as the agent works it, from the frame that holds the form. Reads only (it tags the buttons).
async function pageCmd(run, job) {
  await withJobTab(run, job, async (page) => {
    if (!page) throw new Stop(`#${job.num}: the job's tab is not open (or the browser is down): form.mjs begin ${job.num}`);
    const frame = await settledFrame(page);
    const { fields, view } = await readPage(frame);
    const robot = await robotState(page).catch(() => 'none');
    run.pageUrl = page.url();
    saveRun(run);
    console.log([...pageLines(job.num, page.url(), fields, view), ...(robot === 'open' || robot === 'box' ? [`${ROBOT_WORDS[robot]}: form.mjs robot ${job.num}`] : [])].join('\n'));
  });
}

// What robot <#> says: where the check stands and what comes next. wait: the end of a --wait ({state, moved}).
// at: { now, was }, the tab's address now and at the run's last command. Nothing found after the page moved on is
// said as such (October 31: they solved it, the page went on, and the agent trusted its older snapshot).
export function robotLines(num, state, wait = null, seconds = 100, at = null) {
  const fresh = `reload the tab, put back what the reload cleared, press the control that brings it, then form.mjs robot ${num} --wait`;
  if (!wait) {
    if (state === 'open' || state === 'box') return [`#${num}: ${ROBOT_WORDS[state]}. If this run began with their "did" on it, they are at the screen: form.mjs robot ${num} --wait. Else: form.mjs ask ${num} robot "<where>", and end your run.`];
    if (state === 'waiting') return [`#${num}: ${ROBOT_WORDS.waiting}. Closed unsolved after their "did": bring a fresh one while they are at the screen: ${fresh}.`];
    const where = !at?.now ? '' : at.was && at.was !== at.now ? ` (the tab moved on since your last command: now ${at.now}, was ${at.was}; a snapshot from before is out of date)` : ` (the tab is at ${at.now})`;
    return [`#${num}: ${ROBOT_WORDS[state]}${where}: go on`];
  }
  if (wait.moved) return [`#${num}: the robot check passed and the page moved on: go on${state !== 'none' && state !== 'passed' ? `. On this page, ${ROBOT_WORDS[state]}` : ''}`];
  if (state === 'passed') return [`#${num}: the robot check passed: go on`];
  if (state === 'none') return [`#${num}: ${ROBOT_WORDS.none}: go on`];
  if (state === 'open' || state === 'box') return [`#${num}: still theirs after ${seconds} s (${ROBOT_WORDS[state]}): form.mjs robot ${num} --wait again`];
  return [`#${num}: no puzzle open and nothing passed: it closed unsolved, or the press brought none. A fresh one while they are at the screen: ${fresh}. Closed unsolved again: form.mjs ask ${num} robot "<where>", and end your run.`];
}

// robot <#> [--wait]: the robot check on the job's tab. --wait: he is at the screen (he said he did it), so wait
// while it is his, up to 100 s a call (a piece's command ends at 2 min). Exit 2 when it hasn't passed. Reads only.
const shortUrl = (u) => { try { const x = new URL(u); return x.host + x.pathname; } catch { return String(u || ''); } };

async function robotCmd(run, job, rest) {
  const wait = rest.includes('--wait');
  await withJobTab(run, job, async (page) => {
    if (!page) throw new Stop(`#${job.num}: the job's tab is not open (or the browser is down): form.mjs begin ${job.num} --here`);
    const res = wait ? await waitRobot(page) : { state: await robotState(page), moved: false };
    const passed = res.moved || res.state === 'passed' || (wait && res.state === 'none');
    const at = { now: shortUrl(page.url()), was: run.pageUrl ? shortUrl(run.pageUrl) : null };
    run.pageUrl = page.url();
    // A pass also closes the phone's view of the tab (lib/apply/phone.mjs).
    if (wait && passed) { step(run, 'The robot check passed', `form.mjs robot ${job.num} --wait`); (run.morrow ||= {}).robotPassed = new Date().toISOString(); }
    saveRun(run);
    console.log(robotLines(job.num, res.state, wait ? res : null, 100, at).join('\n'));
    if (wait && !passed) process.exitCode = 2;
  });
}

// The options worth showing for an answer that matched none: the ones sharing a word with it first (a long
// Workday list shows "Computer and Information Science" for "Computer Science"), then the list's head, 25 in all.
export function nearOptions(options, value, limit = 25) {
  const words = String(value ?? '').toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length >= 4);
  const shared = (o) => words.filter(w => o.toLowerCase().includes(w)).length;
  const near = options.filter(o => shared(o) > 0).sort((a, b) => shared(b) - shared(a));
  return [...near, ...options.filter(o => !near.includes(o))].slice(0, limit);
}

// What the page holds for a set control, as the record keeps it.
const recordValue = (r) => (r.control.kind === 'checkbox' ? (r.now ? 'checked' : 'unchecked') : r.now != null && String(r.now).trim() !== '' ? String(r.now) : String(r.control.picked ?? r.item.value));

// What a fill records: `own`, the controls the agent set (its source and unsure mark), and `rest`, every other
// control the page holds a value in that the record doesn't know yet (the site's own: a saved profile, Autofill
// with Resume), as the record's 'form', one row per label (a dropdown's hidden twin is the same question). A
// control the agent named and could not set is neither.
export function recordedQuestions(results, after, known = new Set()) {
  const own = results.filter(r => r.ok).map(r => ({
    label: r.control.label, value: recordValue(r), kind: recordKind(r.control.kind), required: r.control.required, options: r.control.options || [],
    source: SOURCES.includes(r.item.source) && r.item.source !== 'form' ? r.item.source : 'profile', unsure: !!r.item.unsure,
  }));
  const named = new Set(results.filter(r => r.control).map(r => r.control.id));
  const mine = new Set([...known, ...results.filter(r => r.control).map(r => r.control.label)]);
  const rest = [];
  for (const c of after) {
    if (named.has(c.id) || mine.has(c.label) || emptyControl(c)) continue;
    mine.add(c.label);
    rest.push({ label: c.label, value: c.kind === 'checkbox' ? 'checked' : String(c.value), kind: recordKind(c.kind), required: c.required, options: c.options || [], source: 'form' });
  }
  return { own, rest };
}

// fill <#> '<json>': the agent's answers put on the page by their labels and read back. What took is recorded as
// this page's questions (the source and the unsure mark are the agent's); what didn't is said, with the options seen.
// --press <id>: when every answer took, that button is pressed (never the submit control), the page waited for and
// printed as page prints it; '[]' with --press only presses.
async function fillCmd(run, job, rest) {
  const at = rest.indexOf('--press');
  const press = at >= 0 ? rest[at + 1] : null;
  if (at >= 0 && !press) throw new Stop(`usage: form.mjs fill ${job.num} '<json>' --press <button id>`);
  const list = parseJson(rest.filter((_, i) => at < 0 || (i !== at && i !== at + 1))[0] ?? '', 'fill');
  const items = list.filter(q => q && typeof q === 'object' && (q.label || q.id));
  if (!items.length && !press) throw new Stop('fill needs this page\'s answers: [{"label","value","source","unsure"}]');
  await withJobTab(run, job, async (page) => {
    if (!page) throw new Stop(`#${job.num}: the job's tab is not open (or the browser is down): form.mjs begin ${job.num}`);
    const frame = await formFrame(page);
    const done = items.length ? await fillLines(run, job, page, frame, items) : { lines: [], refused: 0, open: 0, page: 0 };
    if (!press) {
      if (!done.refused && !done.open) done.lines.push(...nextLines(job.num, (await readPage(frame)).view, false));
      return console.log(done.lines.join('\n'));
    }
    if (done.refused) {
      process.exitCode = 2;
      return console.log([...done.lines, `Nothing pressed: ${done.refused} answer(s) did not take.`].join('\n'));
    }
    const { view } = await readPage(frame);
    // The page's step button, kept on its record for a replay (form.mjs replay).
    await pressLines(run, job, page, frame, press, view, done.lines, (res, from) => {
      const pages = run.agent?.pages || [];
      const k = done.page ? done.page - 1 : pages.findLastIndex(p => p.url === from);
      if (pages[k]) pages[k].press = res.words;
    });
  });
}

// The control pressed (never the submit control), the page waited for and printed as page prints it. keep(res, from):
// what the press leaves on the record.
async function pressLines(run, job, page, frame, id, view, lines, keep = () => {}) {
  const from = page.url();
  const res = await pressStep(page, frame, id, { ats: job.ats, step: view?.step });
  if (!res.pressed) {
    process.exitCode = 2;
    return console.log([...lines, `! ${res.why}${res.submit ? ` (a Prepare: form.mjs finish ${job.num}; a Send: grant, then press it yourself)` : ''}`].join('\n'));
  }
  keep(res, from);
  const now = await settledFrame(page);
  const read = await readPage(now);
  const robot = await robotState(page).catch(() => 'none');
  run.pageUrl = page.url();
  saveRun(run);
  console.log([
    ...lines,
    `Pressed ${id} ${JSON.stringify(res.words)}; ${res.changed ? 'the page now:' : 'the page did not change in 10 s; it shows:'}`,
    ...pageLines(job.num, page.url(), read.fields, read.view),
    ...(robot === 'open' || robot === 'box' ? [`${ROBOT_WORDS[robot]}: form.mjs robot ${job.num}`] : []),
  ].join('\n'));
}

// press <#> <id>: any control page printed (a list, a box, a link, a button) pressed, the page waited for and printed,
// an open list's options with it; never the submit control. 120 of 210 browser_clicks on printed ids took a read turn
// after (November 1). A step button's words go on the record for a replay, as fill --press keeps them.
async function pressCmd(run, job, rest) {
  const id = String(rest[0] || '').trim();
  if (!id) throw new Stop(`usage: form.mjs press ${job.num} <id>   (an id form.mjs page printed)`);
  await withJobTab(run, job, async (page) => {
    if (!page) throw new Stop(`#${job.num}: the job's tab is not open (or the browser is down): form.mjs begin ${job.num}`);
    const frame = await formFrame(page);
    const { view } = await readPage(frame);
    await pressLines(run, job, page, frame, id, view, [], (res, from) => {
      if (!res.changed || !FORWARD_WORDS.test(res.words)) return;
      const pages = run.agent?.pages || [];
      const k = pages.findLastIndex(p => p.url === from);
      if (pages[k]) pages[k].press = res.words;
    });
  });
}

// The answers put on the page and recorded; { lines, refused, open }.
async function fillLines(run, job, page, frame, items) {
  const { results, after, open } = await fillPage(frame, items);
  const url = page.url();
  const set = results.filter(r => r.ok);
  const known = new Set((run.agent?.pages || []).flatMap(p => p.questions.map(q => q.label)));
  const { own, rest } = recordedQuestions(results, after, known);
  const questions = [...own, ...rest];
  const lines = [];
  let recorded = 0;
  if (questions.length) {
    const { n, page: p, again } = recordPage(run, url, questions, after.map(c => c.label));
    recorded = p;
    step(run, `Filled in ${again ? 'more of ' : ''}page ${p} (${n} question${n === 1 ? '' : 's'})`, `form.mjs fill ${job.num}`, 'now');
    lines.push(`#${job.num}: ${own.length} of ${items.length} set and recorded on page ${p}${rest.length ? `, with ${rest.length} the site had filled` : ''}`);
  } else lines.push(`#${job.num}: nothing of ${items.length} could be set`);
  run.pageUrl = url;
  saveRun(run);
  for (const r of set) lines.push(`- "${r.control.label}" = ${JSON.stringify(recordValue(r))}${r.error ? `; the site says "${r.error}"` : ''}`);
  for (const q of rest) lines.push(`- "${q.label}" = ${JSON.stringify(q.value)} (the site had it; drop it if it is no question of the application)`);
  for (const r of set.filter(x => x.error)) lines.push(`! "${r.control.label}" is set, but the site says "${r.error}": check it on the page.`);
  for (const r of results.filter(x => !x.ok)) {
    const label = r.control?.label || r.item.label || r.item.id;
    const extra = [
      r.options?.length ? `its options: ${nearOptions(r.options, r.item.value).map(o => `"${o}"`).join(', ')}` : '',
      r.near ? `this page's controls: ${r.near.map(l => `"${l}"`).join(', ')}` : '',
      r.error ? `the site says "${r.error}"` : '',
    ].filter(Boolean).join('; ');
    lines.push(`! "${label}": ${r.why}${extra ? `; ${extra}` : ''}. Set it yourself and record it, or ask.`);
  }
  if (open.length) lines.push(`still required and empty: ${open.map(c => `"${c.label}"`).join(', ')}`);
  const bare = missingOptions(own);
  if (bare.length) lines.push(`! ${bare.length} choice question(s) without their options (${bare.map(l => `"${l}"`).join(', ')}): record the page again with each one's options`);
  return { lines, refused: results.filter(x => !x.ok).length, open: open.length, page: recorded };
}

// replay <#>: a Send on a form opened afresh (its tab was gone) puts the recorded pages back in one call.
const REPLAY = {
  end: 'Every recorded page is back; this page comes after them: check it (the submit control\'s page, or one more to do yourself).',
  unknown: 'This page is none the record has (a sign-in, a page the site added): do it yourself, then form.mjs replay again.',
  refused: 'An answer did not go back (below): set it yourself and record the page.',
  missing: 'A recorded question is not on this page: the form has changed; go on yourself.',
  new: 'This page has a required field the record lacks: answer it from what is on file, record the page, and go on yourself.',
  stayed: 'The press came back to a page already done: read the site\'s errors below.',
  unchanged: 'The page did not change in 10 s after the press.',
  button: 'No step button known on this page: press it yourself, then form.mjs replay again.',
  submit: 'This page shows the submit control, and the recorded pages said above never came: check their sent answers on it.',
  max: 'Too many pages: go on yourself.',
};

async function replayCmd(run, job) {
  if (!run.agent?.pages?.length) throw new Stop(`#${job.num}: nothing recorded to put back: fill the form page by page`);
  await withJobTab(run, job, async (page) => {
    if (!page) throw new Stop(`#${job.num}: the job's tab is not open (or the browser is down): form.mjs begin ${job.num}`);
    const res = await replayForm(page, run, { sent: readGrant(job.num)?.answers || [], files: Object.values(filesOf(job)), ats: job.ats });
    const frame = await formFrame(page);
    const read = await readPage(frame);
    const robot = await robotState(page).catch(() => 'none');
    run.pageUrl = page.url();
    const back = res.log.filter(l => / put back$/.test(l)).length;
    if (back) step(run, `Put the recorded answers back (${back} page${back === 1 ? '' : 's'})`, `form.mjs replay ${job.num}`);
    saveRun(run);
    if (res.stop !== 'end' && res.stop !== 'submit') process.exitCode = 2;
    console.log([
      ...res.log.map(l => `- ${l}`),
      ...(res.bad || []).map(b => `! "${b.label}": ${b.why}`),
      ...(res.labels?.length ? [`! ${res.labels.map(l => `"${l}"`).join(', ')}`] : []),
      ...(res.why ? [`! ${res.why}`] : []),
      `#${job.num}: ${REPLAY[res.stop]}`,
      ...pageLines(job.num, page.url(), read.fields, read.view),
      ...(robot === 'open' || robot === 'box' ? [`${ROBOT_WORDS[robot]}: form.mjs robot ${job.num}`] : []),
    ].join('\n'));
  });
}

// What still reaches his phone unanswered: the record's required rows with no value. Each is his to answer
// there, unless it is no question of the application: then drop it.
function openLines(run, job) {
  const sheet = sheetOf(run, job);
  const by = (s) => sheet.questions.filter(q => q.source === s).length;
  const open = sheet.questions.filter(q => q.value == null && q.source !== 'consent' && q.required);
  const unsure = (run.agent?.pages || []).flatMap(p => p.questions).filter(q => q.unsure).length; // the sheet drops the mark
  return [
    `#${job.num} ${sheet.stage}${sheet.blocker ? ` ${sheet.blocker}` : ''}: ${sheet.questions.length} questions, ${by('drafted')} drafted, ${open.length} open${unsure ? `, ${unsure} marked unsure` : ''}`,
    ...(open.length ? [`open, going to their phone as unanswered: ${open.map(q => `"${q.label}"`).join(', ')}. One that is no question of the application (a sign-up box, a robot check): form.mjs drop ${job.num} "<label>". One the form asks and nothing on file answers: form.mjs ask ${job.num} answer.`] : []),
  ];
}

// drop <#> "<label>" ["<label>" …]: a recorded row that is no question of the application (a sign-up box, a robot
// check's box, a question the form stopped showing) goes off the record; a finished record is finished again.
function drop(run, job, rest) {
  const labels = rest.map(s => String(s).trim()).filter(Boolean);
  if (!labels.length) throw new Stop(`usage: form.mjs drop ${job.num} "<label>" ["<label>" …]`);
  const pages = run.agent?.pages || [];
  const gone = [];
  for (const want of labels) {
    // The row named exactly, on any page, before one that reads the same.
    const hit = [(q) => q.label === want, (q) => sameQuestion(q.label, want)].map(test => pages.map(p => [p, p.questions.findIndex(test)]).find(([, i]) => i >= 0)).find(Boolean);
    if (hit) { const [p, i] = hit; gone.push(p.questions[i].label); p.questions.splice(i, 1); }
  }
  if (!gone.length) throw new Stop(`#${job.num}: no recorded question named ${labels.map(l => `"${l}"`).join(', ')}`);
  const missing = labels.filter(l => !gone.some(g => g === l || sameQuestion(g, l)));
  if (run.agent?.finished) refinishAgent(run);
  step(run, `Took off the record: ${gone.map(g => `"${g}"`).join(', ')} (no question of this application)`, `form.mjs drop ${job.num}`);
  saveRun(run);
  console.log([`#${job.num}: off the record: ${gone.map(g => `"${g}"`).join(', ')}`, ...(missing.length ? [`! not on the record: ${missing.map(l => `"${l}"`).join(', ')}`] : []), ...openLines(run, job)].join('\n'));
}

async function main() {
  const [sub, ref, ...rest] = process.argv.slice(2);
  if (!['brief', 'note', 'gap', 'drop', 'stop'].includes(sub)) assertApplicationAutomation(ROOT);
  if (!SUBS.includes(sub) || !/^#?\d+$/.test(String(ref || ''))) { console.log(`usage: form.mjs ${SUBS.join('|')} <#> ...`); process.exit(2); }
  const job = resolveJob(ref.replace(/^#/, ''));
  const run = readRun(job);

  if (sub === 'ask') return ask(run, job, rest);
  if (sub === 'gap') return gap(run, job, rest.join(' ').trim());
  if (sub === 'brief') return console.log(rest[0] === 'cv' ? cvOf() : briefOf(job, run));
  if (sub === 'record') return record(run, job, rest);
  if (sub === 'page') return pageCmd(run, job);
  if (sub === 'robot') return robotCmd(run, job, rest);
  if (sub === 'fill') return fillCmd(run, job, rest);
  if (sub === 'press') return pressCmd(run, job, rest);
  if (sub === 'replay') return replayCmd(run, job);
  if (sub === 'drop') return drop(run, job, rest);
  if (sub === 'outcome') return outcome(run, job, rest);
  if (sub === 'begin') return begin(run, job, rest);
  if (sub === 'note') {
    const file = note(job, rest.filter(r => r !== '--ats').join(' '), { ats: rest.includes('--ats') });
    return console.log(`#${job.num}: noted in ${file.slice(ROOT.length + 1)}; every later run on this site reads it.`);
  }
  if (sub === 'grant') {
    const grant = readGrant(job.num);
    const checked = validateSendGrant(grant, run, job, { root: ROOT });
    if (checked.ok) return console.log(`#${job.num}: their Send of ${clock(grant.at)} stands; recorded answers and document bytes verified`);
    console.log(`#${job.num}: ${checked.why} Do not press the submit control`);
    process.exit(2);
  }
  if (sub === 'use') {
    const url = rest.find(a => /^https?:\/\//.test(a));
    if (!url) throw new Stop('usage: form.mjs use <#> <url> [note]');
    // A public page only: never an address on this computer or its network, by literal or by what it resolves to.
    // A name that resolves to nothing says nothing about where it points, so it isn't refused for that.
    if (rejectPrivateOrInvalid(url)) throw new Stop(`not a public page: ${url}`);
    try { await validateUrlSecurity(url); } catch (e) { if (e?.livenessCode !== 'dns_no_addresses') throw new Stop(`not a public page: ${url}`); }
    setApplyUrl(job.num, url, rest.filter(a => a !== url).join(' '));
    const twins = samePosting(job.num, url).map(j => `#${j.num} (${j.company}, ${j.status})`);
    return console.log(`#${job.num}: applies at ${url} from now on; form.mjs begin ${job.num}${twins.length ? `\nThe same posting is on ${twins.join(', ')}: this row may be its copy.` : ''}`);
  }
  if (sub === 'finish') {
    if (!run.agent?.pages?.length) throw new Stop(`#${job.num}: nothing recorded yet: form.mjs record ${job.num} each page, then finish`);
    finishAgent(run, run.pageUrl);
    finishSteps(run.morrow ||= {});
    step(run, 'Filled in every page, up to the submit control', `form.mjs finish ${job.num}`);
  } else {
    if (!STOPS.includes(rest[0])) throw new Stop(`stop <#> ${STOPS.join('|')} "<why>"`);
    const why = rest.slice(1).join(' ').trim() || rest[0];
    stopAgent(run, rest[0], why, run.pageUrl);
    finishSteps(run.morrow ||= {});
    step(run, `Stopped: ${why}`, `form.mjs stop ${job.num} ${rest[0]}`);
  }
  saveRun(run);
  console.log(openLines(run, job).join('\n'));
}

if (isMainModule(import.meta.url)) {
  main().catch((err) => {
    console.log((err instanceof Stop || err.code === 'packets_only') ? err.message : `form.mjs broke: ${String(err?.message || err).split('\n')[0].slice(0, 200)}`);
    process.exit((err instanceof Stop || err.code === 'packets_only') ? 2 : 1);
  });
}
