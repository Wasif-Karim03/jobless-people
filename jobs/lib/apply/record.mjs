// The answer list (modes/morrow.md, Apply): the agent records each page's questions as it leaves the
// page (form.mjs record), and finish or stop turns them into the run's lastFill, the shape the sheet
// and the phone read. Pure: it touches no page.

import { CONSENT_LABEL } from './answers.mjs';
import { keepAnswer, adoptKept } from './kept.mjs';

// Boxes he never ticks: newsletters, marketing, texts, job alerts, talent communities.
export const OPT_IN = /newsletter|marketing|promotion|offers|text messages|\bsms\b|job alerts|talent (community|network)|stay in touch/i;

// One question: { label, kind, required, value, source, options }. source: profile | learned |
// kept (the answer kept with the job: the candidate's, or a rewrite) | form (the site had it) |
// consent | drafted | you (only the candidate knows), or none.
const KIND = { textbox: 'text', combobox: 'select', listbox: 'select', radiogroup: 'radio', checkbox: 'checkbox', file: 'file', textarea: 'textarea' };
export const SOURCES = ['profile', 'learned', 'kept', 'form', 'consent', 'drafted', 'you'];
export const clean = (q) => ({
  label: String(q.label || '').trim(), kind: KIND[q.kind] || q.kind || 'text', required: !!q.required,
  value: q.value == null || String(q.value).trim() === '' ? null : String(q.value), source: SOURCES.includes(q.source) ? q.source : null,
  options: Array.isArray(q.options) ? q.options.map(String).slice(0, 40) : [],
  ...(q.unsure ? { unsure: true } : {}),
  ...(q.noField === true ? { noField: true } : {}),
});

// The choice questions recorded without their options: the phone shows a choice by its options.
export const missingOptions = (questions) => (questions || []).map(clean).filter(q => q.label && ['select', 'radio'].includes(q.kind) && !q.options.length).map(q => q.label);

export function beginAgent(run, now = new Date()) {
  run.agent = { at: now.toISOString(), pages: [] };
  return run;
}

// One question, one entry: a page recorded again (with its options, or in a later pass over the form) updates
// its questions where they stand, and a guess stays marked while its answer reads the same (#2005, October 29).
// Returns { n, page (1-based), again }.
// A password box is no question of the application: the sign-up page's "Password" and "Confirm Password",
// recorded empty, held #1598 on To check as unanswered (October 30). The one fixed rule here.
const PASSWORD = /\bpassword\b/i;

// `onPage`: every control label the page shows now, when known. The page is then the recorded one most of whose
// questions it shows (more than half), and a label recorded on another page is this page's too: a label alone put
// Workday's step 5 on page 1, and two fills on one Oracle section made two pages (November 1).
const TWIN = / \((\d+)\)$/;
const shownPage = (pages, onPage) => {
  const here = new Set(onPage.map(l => String(l).replace(TWIN, '')));
  let best = -1, score = 0;
  pages.forEach((p, i) => {
    const qs = p.questions.filter(q => q.label);
    const share = qs.length ? qs.filter(q => here.has(q.label.replace(TWIN, ''))).length / qs.length : 0;
    if (share > 0.5 && share >= score) { best = i; score = share; }
  });
  return best;
};

export function recordPage(run, url, questions, onPage = null) {
  run.agent ||= { at: new Date().toISOString(), pages: [] };
  const qs = (questions || []).map(clean).filter(q => q.label && !PASSWORD.test(q.label));
  // Two fields with one label on a page stay two questions: the second is "<label> (2)".
  const seen = new Map();
  for (const q of qs) {
    const n = (seen.get(q.label) || 0) + 1;
    seen.set(q.label, n);
    if (n > 1) q.label = `${q.label} (${n})`;
  }
  const pages = run.agent.pages;
  const shown = onPage ? shownPage(pages, onPage) : -1;
  const where = new Map();
  pages.forEach((p, i) => { if (!onPage || i === shown) p.questions.forEach((q, j) => where.set(q.label, [i, j])); });
  const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
  let page = shown;
  const added = [];
  for (const q of qs) {
    const at = where.get(q.label);
    if (!at) { added.push(q); continue; }
    const was = pages[at[0]].questions[at[1]];
    if (was.unsure && same(was.value, q.value)) q.unsure = true;
    pages[at[0]].questions[at[1]] = q;
    if (page < 0) page = at[0];
  }
  const again = page >= 0;
  if (again) pages[page].questions.push(...added);
  else page = pages.push({ url, questions: added }) - 1;
  delete run.agent.finished;
  if (url) run.pageUrl = url;
  return { n: qs.length, page: page + 1, again };
}

// He agrees to every terms box (user 2026-10-27), so one stays his agreement however it was recorded.
const consentBox = (q) => q.source === 'consent' || (q.kind === 'checkbox' && q.required && CONSENT_LABEL.test(q.label.toLowerCase()) && !OPT_IN.test(q.label));

// The recorded questions as a fill's buckets. A drafted answer, or one only the candidate could
// give, is kept with the job (it shows as theirs to check); the rest the form holds.
export function lastFillOf(run) {
  const byLabel = new Map();
  for (const p of run.agent?.pages || []) for (const q of p.questions) byLabel.set(q.label, q);
  const fill = { filled: [], asked: [], optional: [], failed: [], kept: [], consentPending: [], skipped: [], agent: true };
  let i = 0;
  for (const q of byLabel.values()) {
    const base = { id: `a${++i}`, label: q.label, kind: q.kind, required: q.required, ...(q.options.length ? { options: q.options } : {}), ...(q.noField === true ? { noField: true } : {}) };
    const kept = adoptKept(run, q.label);
    if (consentBox(q)) fill.filled.push({ ...base, key: 'consent', value: q.value ?? 'Yes' });
    else if (q.value != null && ['kept', 'drafted', 'you'].includes(q.source)) {
      // The kept answer typed as it stands keeps its entry (a rewrite stays a rewrite).
      if (!kept || String(kept.value) !== q.value) keepAnswer(run, q.label, q.value, { source: q.source === 'you' ? 'you' : 'drafted' });
      fill.filled.push({ ...base, key: 'override', value: q.value });
    } else if (q.value != null && q.source === 'form') fill.kept.push({ ...base, key: null, value: q.value });
    else if (q.value != null) fill.filled.push({ ...base, key: q.source === 'learned' ? 'learned' : q.source === 'consent' ? 'consent' : q.kind === 'file' ? 'resume' : 'profile', value: q.value });
    else (q.required ? fill.asked : fill.optional).push({ ...base, key: null, reason: q.source === 'you' ? 'only you know this' : 'open' });
  }
  return fill;
}

// The fill event goes after the keeps: an answer kept later than the fill reads as not typed.
const fillEvent = (fill) => ({ at: new Date().toISOString(), type: 'fill', filled: fill.filled.length + fill.kept.length, asked: fill.asked.length, failed: fill.failed.length, agent: true });

// The form is filled up to its submit control: the run's answer list becomes the sheet.
export function finishAgent(run, url) {
  if (!run.agent?.pages?.length) throw new Error('nothing recorded: record each page before finish');
  const fill = lastFillOf(run);
  run.lastFill = fill;
  run.earlierFilled = [];
  run.agent.finished = new Date().toISOString();
  if (url) run.pageUrl = url;
  (run.events ||= []).push(fillEvent(fill));
  return fill;
}

// A finished record changed since (a row dropped): the sheet is remade from it, and the fill event keeps its
// time, so an answer he kept after the finish still reads as his.
export function refinishAgent(run) {
  const fill = lastFillOf(run);
  run.lastFill = fill;
  const event = [...(run.events || [])].reverse().find(e => e.type === 'fill' && e.agent);
  if (event) Object.assign(event, { filled: fill.filled.length + fill.kept.length, asked: fill.asked.length, failed: fill.failed.length });
  return fill;
}

// Why the agent stopped, as the events the sheet reads: the posting gone, no application there, or
// another reason in the agent's words (US citizenship required). What only he can do is an ask, not a stop.
export const STOPS = ['closed', 'no-form', 'other'];
export function stopAgent(run, kind, reason, url) {
  if (!STOPS.includes(kind)) throw new Error(`stop kind is one of ${STOPS.join(', ')}`);
  const at = new Date().toISOString();
  if (url) run.pageUrl = url;
  run.events ||= [];
  if (kind === 'closed') run.events.push({ at, type: 'closed', url, evidence: reason });
  else if (kind === 'no-form') run.events.push({ at, type: 'no-form', url, error: reason, agent: true });
  else {
    // What was answered before the stop still shows; the wall says why the rest waits.
    const fill = lastFillOf(run);
    fill.wall = reason;
    run.lastFill = fill;
    run.earlierFilled = [];
    run.events.push(fillEvent(fill));
  }
  return run;
}
