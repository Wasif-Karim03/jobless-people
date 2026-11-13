// The jobs list (protocol §5 `jobs`, v9): every job with its state and the fields of the protocol's
// job table, plus the epoch. The one way the list is made. Reads the job folders (job.json, run.json,
// report.md, posting.md), the people and Your answers; the companion adds what only it knows (the line
// and the live line) as `work`: { "<num>": { state, line, live, since } }. Each job also carries what
// the companion used to read from the run file itself: accountOk, fixing, walkedToSubmitAt, tabId.
// Read-only and no model, but for the phone view's key, made once (lib/apply/phone.mjs).

import { readFileSync } from 'fs';
import { join } from 'path';
import { ROOT, jobView, wallOf, detectAts } from '../apply/jobs.mjs';
import { paths } from '../root.mjs';
import { readProfile } from '../profile.mjs';
import { jobNumbers, readJob as readJobFile } from '../store/job.mjs';
import { readEpoch } from '../store/stamp.mjs';
import { buildReadyRows } from '../view/ready-rows.mjs';
import { parseMachineSummary } from '../view/machine-summary.mjs';
import { parseReportFields } from '../view/report-fields.mjs';
import { closeDate, localToday } from '../view/dates.mjs';
import { roleFuzzyMatch } from '../hunt/role-matcher.mjs';
import { stageOf, blockerOf, preparedAt, sheetOf } from '../apply/sheet.mjs';
import { siteOf } from './site.mjs';
import { lanAddress, phoneLink } from '../apply/phone.mjs';
import { readJob, morrowOf } from './store.mjs';
import { readClosed, closedWhy } from './closed.mjs';
import { unsureCount, confirmedNow } from './sheet.mjs';
import { newestRule } from './your-answers.mjs';

// The work mode in one word.
const MODES = [['hybrid', 'Hybrid'], ['remote', 'Remote'], ['on-site', 'On-site'], ['on site', 'On-site'], ['onsite', 'On-site'], ['office', 'On-site']];
export function mode(raw) {
  const s = String(raw ?? '').toLowerCase();
  const hits = MODES.map(([k, v]) => [s.indexOf(k), v]).filter(([i]) => i >= 0).sort((a, b) => a[0] - b[0]);
  return hits[0]?.[1] ?? null;
}

const WORKING = ['sending', 'fixing', 'preparing', 'making', 'line'];
const day = (iso) => (iso ? String(iso).slice(0, 10) : null);
const companyKey = (c) => String(c || '').toLowerCase().replace(/[^a-z0-9]+/g, '');

// Below the bar stays in the store but off Morrow, whatever the report says: profile.yml
// tracker.deck_min_score; 3.5 when it has none (Bamyani, 2026-10-28: "below 3.5 stays off Morrow").
const inDeck = (v, bar = 3.5) => v.scoreValue >= bar && (v.decision === 'apply' || v.decision === 'consider');

// Why a stopped job is stuck, in the person's words.
function stuckWords(run, blocker, site) {
  const on = site ? ` on ${site}` : '';
  const fill = run.lastFill || {};
  switch (blocker) {
    case 'captcha': return `Robot check${on}, waiting on your computer`;
    case 'login': return `Sign-in refused${on}`;
    case 'code': return `Needs an email code${on}`;
    case 'email': return `Needs its email checked${on}`;
    case 'terms': return `Terms to agree to${on}`;
    case 'no-form': return 'No application form found';
    case 'field': return (fill.failed || []).find(f => f.required)?.label || `A required field won't take${on}`;
    case 'account': return `Needs an account${on}`;
    default: return fill.wall || `Stopped${on}`;
  }
}

// Where an evaluated job stands. { state, ask?, closedWhy?, fixed?, unsure? }
function evaluatedState({ num, run, job, work, closed, wall, site }) {
  const m = morrowOf(run);
  if (m.dropped) return { state: 'dropped' };
  const why = closedWhy(closed, num);
  if (why) return { state: 'closed', closedWhy: why };
  // A question's why (the agent's reason for asking, at most 300 characters) goes to the phone's Why row (protocol §5).
  if (m.ask) return { state: m.ask.kind, ask: { id: m.ask.id, words: m.ask.words, ...(m.ask.site ? { site: m.ask.site } : {}), remember: !!m.ask.remember, ...(m.ask.questions ? { questions: m.ask.questions } : {}) } };
  const w = work?.[num];
  if (w && WORKING.includes(w.state)) return { state: w.state, line: w.line, live: w.live, since: w.since };
  if (m.v8) {
    const stage = stageOf(run);
    const at = (run.events || []).findLast(e => ['closed', 'account-wall', 'consent-gate', 'no-form', 'fill'].includes(e.type))?.at;
    if (stage === 'closed') return { state: 'closed', closedWhy: (run.events || []).findLast(e => e.type === 'closed')?.evidence || 'Page gone' };
    if (stage === 'unsure') return { state: 'stuck', ask: { id: `stop-${num}-${Date.parse(run.pendingSubmit?.at) || 0}`, words: run.pendingSubmit?.why || "The last send wasn't confirmed: check at your computer", remember: false, unconfirmed: true } };
    if (stage === 'computer') {
      const blocker = blockerOf(run);
      const state = blocker === 'captcha' ? 'robot' : 'stuck';
      return { state, ask: { id: `stop-${num}-${Date.parse(at) || 0}`, words: stuckWords(run, blocker, site), ...(site ? { site } : {}), remember: false } };
    }
    if (stage !== 'new') {
      const sheet = sheetOf(run, job);
      const unsure = unsureCount(run, sheet);
      const fixed = !!m.fixed && !confirmedNow(run, sheet.hash);
      return unsure > 0 || fixed ? { state: 'check', fixed, unsure } : { state: 'ready' };
    }
  }
  return { state: wall === 'none' ? 'new' : 'account' };
}

// The report's Machine Summary and header fields, as the deck reads them.
function readReport(root, num) {
  const file = join(paths(root).job(num), 'report.md');
  let text;
  try { text = readFileSync(file, 'utf8'); } catch { return null; }
  return { summary: parseMachineSummary(text), fields: parseReportFields(text), file };
}

// The companion's own reads of the run file, carried in the list instead.
function companionFields(run) {
  const m = morrowOf(run);
  const walked = (m.steps || []).filter(s => String(s?.command || '').startsWith('form.mjs finish')).map(s => s.at).filter(Boolean).sort().at(-1);
  return { accountOk: !!m.accountOk, fixing: m.fixing && typeof m.fixing === 'object' ? m.fixing : null, walkedToSubmitAt: walked || null, tabId: run.tabId ?? null };
}

export function buildJobs({ root = ROOT, work = {}, now = new Date(), today = localToday(now), address = lanAddress() } = {}) {
  const closed = readClosed(root);
  const profile = readProfile(root);
  const min = Number(profile.tracker?.deck_min_score);
  const bar = profile.tracker?.deck_min_score != null && Number.isFinite(min) ? min : undefined;
  const homeWords = Array.isArray(profile.location?.home_words) ? profile.location.home_words : [];
  const all = jobNumbers(root).map(n => readJobFile(root, n)).filter(Boolean);
  const appliedRows = all.filter(j => j.status === 'applied').map(j => ({ company: companyKey(j.company), role: j.role, date: j.applied?.date || null }));
  const out = [];
  for (const f of all) {
    if (f.status === 'discarded') continue;
    const isApplied = f.status === 'applied';
    const rep = readReport(root, f.num);
    const row = { num: f.num, company: f.company, role: f.role, score: f.score == null ? '' : String(f.score), status: 'Evaluated', url: f.url, notes: f.notes };
    const v = buildReadyRows([row], new Map(rep ? [[f.num, rep]] : []), 'all', { today, homeWords })[0];
    if (!v) continue;
    v.decision = f.decision || v.decision;
    const run = readJob(f.num, root);
    const m = morrowOf(run);
    if (!isApplied && !inDeck(v, bar) && !m.v8 && !m.dropped) continue;
    const job = jobView(f, root, today);
    const site = siteOf(run.pageUrl || job.url, job.ats || detectAts(job.url || ''));
    const wall = wallOf(job);
    const j = {
      num: f.num, company: v.company, role: v.role, score: Number.isFinite(v.scoreValue) ? v.scoreValue : null,
      why: (v.topStrengths || []).slice(0, 6), location: f.location ?? v.location ?? null, workMode: mode(f.workMode ?? v.workMode), comp: v.comp ?? null,
      posted: f.posted ?? v.posted ?? null, closes: closeDate(f.notes), url: job.postingUrl ?? v.url ?? null, site, report: job.report,
      resume: job.resume, resumeName: null, coverLetter: job.coverLetter, jd: job.posting, wall,
      sheet: run.lastFill ? sheetOf(run, job).hash : null, steps: (m.steps || []).length,
      ...companionFields(run),
    };
    if (isApplied) {
      const sentAt = f.applied?.date || day(run.submitted?.at) || null; // the local day; the submit time is UTC
      out.push({ ...j, state: 'sent', sentAt, since: sentAt });
      continue;
    }
    const st = evaluatedState({ num: f.num, run, job, work, closed, wall, site });
    const entry = { ...j, state: st.state };
    if (st.ask) entry.ask = st.ask;
    // A robot check he can do from his phone, on the home Wi-Fi: its link opens the job's tab there.
    if (st.state === 'robot' && st.ask) { const view = phoneLink(f.num, { root, address }); if (view) st.ask.view = view; }
    if (st.closedWhy) entry.closedWhy = st.closedWhy;
    if (st.state === 'check') { entry.fixed = st.fixed; entry.unsure = st.unsure; }
    if (WORKING.includes(st.state)) { entry.live = st.live ?? ''; if (st.state === 'line') entry.line = st.line ?? 0; }
    if (st.state === 'new' || st.state === 'account') {
      const mine = companyKey(f.company);
      const hit = appliedRows.find(a => a.company && a.company === mine && roleFuzzyMatch(f.role, a.role));
      if (hit) entry.applied = hit.date;
    }
    entry.since = st.since || m.ask?.at || m.dropped?.at || (st.state === 'closed' ? closed.jobs?.[f.num]?.at : null) || (preparedAt(run)) || f.found;
    out.push(entry);
  }
  out.sort((a, b) => b.num - a.num);
  const message = { at: now.toISOString(), epoch: readEpoch(root), jobs: out };
  const rule = newestRule(root);
  if (rule) {
    const nums = out.filter(j => (j.state === 'ready' || j.state === 'check') && !(morrowOf(readJob(j.num, root)).rulesDone || []).includes(rule.id)
      && String(preparedAt(readJob(j.num, root)) || '') < rule.at).map(j => j.num);
    if (nums.length) message.rule = { words: rule.words, nums };
  }
  return message;
}
