// The sheet (protocol §5 "The sheet", v9): v4's sheet (lib/apply/sheet.mjs) with, per question,
// unsure / written / tidied / fixed, and the job's steps, sent, people (every job), finding and the
// open notes (what the Fix agent reads). No replies: after Applied is Duet's. Pure apart from the reads
// of the job's own files and people.tsv.

import { sheetOf } from '../apply/sheet.mjs';
import { normQuestion } from '../apply/answers.mjs';
import { ROOT } from '../apply/jobs.mjs';
import { sameAnswer } from './submit.mjs';
import { morrowOf, openNotes } from './store.mjs';
import { tidiedKeys } from './your-answers.mjs';
import { peopleFor } from './people.mjs';

// Written for the job: what the agent says it wrote (drafted), or a rewrite of his answer.
const WRITTEN = ['drafted', 'rewritten'];

// Answers that are not the agent's own: the brief's, his (an ask he answered), a consent, the form's.
const GIVEN = ['profile', 'learned', 'kept', 'consent', 'form'];

// The questions the agent marked as its own guesses, from the pages it recorded. A mark on an answer the brief
// gave is noise (October 30: seven on one form were mostly how-heard, a contractor no, a hybrid yes):
// only the agent's own answers (a pick the list forced, a guess, a draft) count.
export function unsureLabels(run) {
  const set = new Set();
  for (const p of run.agent?.pages || []) for (const q of p.questions || []) if (q.unsure && !GIVEN.includes(q.source)) set.add(q.label);
  return set;
}

// Is this the sheet he last confirmed?
export const confirmedNow = (run, hash) => morrowOf(run).confirmed?.hash === hash;

// How many answers are the agent's guesses (or still open), unless he has confirmed this sheet.
export function unsureCount(run, base = sheetOf(run, null)) {
  if (confirmedNow(run, base.hash)) return 0;
  const marked = unsureLabels(run);
  const cleared = new Set(morrowOf(run).cleared || []);
  return base.questions.filter(q => !cleared.has(q.label) && q.source !== 'consent' && (marked.has(q.label) || (q.required && q.value == null))).length;
}

export function questionsV8(run, base, { root = ROOT, now = Date.now() } = {}) {
  const m = morrowOf(run);
  const marked = unsureLabels(run);
  const cleared = new Set(m.cleared || []);
  const confirmed = confirmedNow(run, base.hash);
  const tidy = tidiedKeys(root, now);
  return base.questions.map(q => {
    const out = { ...q };
    delete out.typed;
    out.unsure = !confirmed && !cleared.has(q.label) && q.source !== 'consent' && (marked.has(q.label) || (q.required && q.value == null));
    out.written = q.value != null && WRITTEN.includes(q.source);
    out.tidied = tidy.has(normQuestion(q.label)) && !out.written;
    const fix = m.fixes?.[q.label];
    if (fix && !confirmed) out.fixed = { was: fix.was ?? null, note: fix.note ?? null };
    // Sent as the form held it (form.mjs record with "why" in a Send): the Applied page shows what went, what he sent and why.
    const went = run.submitted ? m.accepted?.[q.label] : null;
    if (went && sameAnswer(went.sent, q.value)) { out.value = went.holds; out.went = { sent: went.sent, why: went.why ?? null }; }
    return out;
  });
}

const stepsOf = (m) => (m.steps || []).map(s => ({ words: s.words, ...(s.command ? { command: s.command } : {}), at: s.at, state: s.state || 'done' }));

// ctx: { sentAt: 'YYYY-MM-DD' | null, company }
export function sheetV8(run, job, ctx = {}) {
  const root = ctx.root || ROOT;
  const base = sheetOf(run, job, { root });
  const m = morrowOf(run);
  const num = base.num ?? job?.num;
  const sentAt = base.sent?.at || ctx.sentAt || null;
  const out = {
    num, at: base.at, stage: base.stage, blocker: base.blocker,
    questions: questionsV8(run, base, { root, now: ctx.now }),
    hash: base.hash, resume: base.resume,
    steps: stepsOf(m),
    ...(sentAt ? { sent: { at: sentAt } } : {}),
  };
  out.people = peopleFor(num, { company: ctx.company || job?.company || '', root });
  if (m.finding) out.finding = m.finding;
  const notes = openNotes(m).map(({ label, text, remember }) => ({ ...(label ? { label } : {}), text, remember }));
  if (notes.length) out.notes = notes;
  return out;
}
