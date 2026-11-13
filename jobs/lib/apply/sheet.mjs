// A job's sheet as data: where it stands (stage), what stopped it (blocker), every question
// with its answer and where the answer came from, and a hash of what would be sent.
// Reads recorded answers and current document bytes; never the browser page.

import { createHash } from 'crypto';
import { artifactSnapshot } from './artifacts.mjs';
import { normQuestion } from './answers.mjs';

const STATE_EVENTS = ['fill', 'closed', 'account-wall', 'consent-gate', 'no-form'];
const CONSENT_KEYS = ['consent', 'today', 'signature'];
const lastState = (run) => (run.events || []).findLast(e => STATE_EVENTS.includes(e.type)) || {};

// A kept answer counts, unless the last fill typed exactly it and the form would not take it.
const usable = (f, kept) => !!kept && !(f.tried != null && String(f.tried) === String(kept.value));

// Required questions the last fill could not answer and nothing usable was kept for.
export function openQuestions(run) {
  return (run.lastFill?.asked || []).filter(f => f.required && !usable(f, run.answers?.[normQuestion(f.label)]));
}

// A required field the last fill had an answer for but could not set: the form is not done,
// and the fill stopped on that page.
const failedRequired = (run) => (run.lastFill?.failed || []).some(f => f.required);

// A fill that found no field at all, on any page, prepared nothing (2026-10-22).
// No application reached: beyond optional extras and alert settings nothing was typed or asked
// (a login page, #1341; job alerts, #1142), or only one email box (a job-alert signup, #1174; an email step, #977).
const emptyFill = (run) => {
  const asked = [...(run.earlierFilled || []), ...['filled', 'asked', 'failed', 'consentPending', 'kept'].flatMap(k => run.lastFill?.[k] || [])]
    .filter(f => !/\balerts?\b/i.test(f.label || ''));
  return !asked.length || (asked.length === 1 && (asked[0].kind === 'email' || /e-?mail/i.test(asked[0].label || '')));
};

// 'new' | 'answers' | 'flagged' | 'review' | 'ready' | 'computer' | 'closed' | 'sent' | 'unsure'
export function stageOf(run) {
  if (run.submitted) return 'sent';
  if (run.pendingSubmit) return 'unsure';
  const t = lastState(run).type;
  if (t === 'closed') return 'closed';
  if (t === 'account-wall' || t === 'consent-gate' || t === 'no-form') return 'computer';
  if (!run.lastFill) return 'new';
  if (run.lastFill.wall || failedRequired(run) || emptyFill(run)) return 'computer';
  if (openQuestions(run).length) return 'answers';
  const qs = questionsOf(run);
  if (qs.some(q => q.flag)) return 'flagged';
  return qs.some(q => !q.typed) ? 'review' : 'ready';
}

// An account event after the last state event says why the account step still stands.
const ACCOUNT_BLOCKER = { 'bad-login': 'login', 'verify-email': 'email', created: 'email', 'robot-check': 'captcha', code: 'code' };
function accountBlocker(run) {
  const ev = run.events || [];
  const state = ev.findLastIndex(e => STATE_EVENTS.includes(e.type));
  const acct = ev.findLastIndex(e => e.type === 'account');
  return acct > state ? ACCOUNT_BLOCKER[ev[acct].state] || 'account' : 'account';
}

// Stopped at an account page, whatever the account events since say about it.
export function atAccountWall(run) {
  const last = lastState(run);
  return last.type === 'account-wall' || (last.type === 'fill' && /^account/i.test(run.lastFill?.wall || ''));
}

// What actually stopped the job: the last event or wall hit, not the site guess.
export function blockerOf(run) {
  if (run.submitted) return null;
  if (run.pendingSubmit) return { 'needs-code': 'code', 'needs-human': 'captcha' }[run.pendingSubmit.state] || 'unsure';
  const t = lastState(run).type;
  if (t === 'account-wall') return accountBlocker(run);
  if (t === 'consent-gate') return 'terms';
  if (t === 'no-form') return 'no-form';
  const wall = t === 'fill' ? run.lastFill?.wall : null;
  // The agent's stop is in its own words; no word in them is read as a stock reason.
  if (wall && byAgent(run)) return 'wall';
  if (!wall) return t !== 'fill' ? null : failedRequired(run) ? 'field' : emptyFill(run) ? 'no-form' : null;
  if (/^account/i.test(wall)) return accountBlocker(run);
  if (/email code/i.test(wall)) return 'code';
  if (/robot|bot-check|puzzle/i.test(wall)) return 'captcha';
  if (/terms/i.test(wall)) return 'terms';
  return 'wall';
}

export const preparedAt = (run) => (run.events || []).findLast(e => e.type === 'fill')?.at ?? null;

// The agent (form.mjs, record.mjs) left the job where it stands; else the old fill script did.
export const byAgent = (run) => lastState(run).agent === true;

// A kept answer saved after the form was last typed is not on the form yet.
const untyped = (run, kept) => { const at = preparedAt(run); return !!kept && !!at && String(kept.at) > at; };

// The buckets of questions the form still waits on: required ones (asked) and the optional ones the agent left
// for the person (October 30: "show them"; before, an optional question left empty never reached the phone).
const OPEN = ['asked', 'optional'];

function question(e, bucket, run) {
  const kept = run.answers?.[normQuestion(e.label)];
  const q = questionOf(e, bucket, run, kept);
  if (q.source === 'consent' || !kept || (OPEN.includes(bucket) && q.value == null)) return { ...q, typed: true };
  const later = untyped(run, kept);
  const mine = later ? { value: String(kept.value), source: kept.source, confirmed: kept.confirmed } : {};
  // Kept after the fill but exactly what the fill typed (Keep mine) is on the form already.
  const typed = !later || (!OPEN.includes(bucket) && String(kept.value) === String(e.value));
  const shown = { ...q, ...mine };
  const flag = kept.flag && shown.source === kept.source && shown.value === String(kept.value) ? { flag: { what: kept.flag.what, why: kept.flag.why, suggestion: kept.flag.suggestion } } : {};
  return { ...shown, typed, ...flag, ...(kept.yours != null && (later || q.source === kept.source) ? { yours: kept.yours } : {}) };
}

function questionOf(e, bucket, run, kept) {
  const base = { label: e.label, kind: e.kind, required: !!e.required, options: e.options || [], ...(e.noField === true ? { noField: true } : {}) };
  const text = (v) => (v == null ? null : String(v));
  // His agreement: a box ticked holds no words; a signature or a typed agreement holds what the agent wrote (#1843).
  if (bucket === 'consentPending' || CONSENT_KEYS.includes(e.key)) return { ...base, value: e.kind === 'checkbox' ? null : text(e.value), source: 'consent', confirmed: false };
  if (OPEN.includes(bucket)) return usable(e, kept) ? { ...base, value: text(kept.value), source: kept.source, confirmed: kept.confirmed } : { ...base, value: null, source: null, confirmed: false };
  const source = e.key === 'override' ? kept?.source || 'you' : bucket === 'kept' ? 'form' : e.key === 'learned' ? 'learned' : 'profile';
  return { ...base, value: text(e.value), source, confirmed: e.key === 'override' && kept ? kept.confirmed : true };
}

function questionsOf(run) {
  const fill = run.lastFill || {};
  const out = new Map();
  for (const [bucket, list] of [['filled', run.earlierFilled], ['filled', fill.filled], ['kept', fill.kept], ['consentPending', fill.consentPending], ['asked', fill.asked], ['optional', fill.optional]]) {
    for (const e of list || []) out.set(e.label, question(e, bucket, run));
  }
  return [...out.values()];
}

// sha256 of the [label, value] pairs by label (a consent entry as 'consent', so ticking it
// changes nothing), resume path and current document identities. A no-field note is no pair.
// An optional question left empty is no pair either: listing it changes no answer.
export const sheetPairs = (questions) => questions.filter(q => q.noField !== true && !(q.value == null && q.required === false)).map(q => [q.label, q.source === 'consent' && (q.kind === 'checkbox' || q.value == null) ? 'consent' : q.value ?? '']).sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
export function sheetHash(questions, resume, artifacts = null) {
  const parts = [sheetPairs(questions), resume ?? ''];
  if (artifacts && Object.values(artifacts).some(Boolean)) parts.push(artifacts);
  return createHash('sha256').update(JSON.stringify(parts)).digest('hex');
}

export function sheetOf(run, job, options = {}) {
  const questions = questionsOf(run);
  const resume = run.resume || job?.resume || null;
  const artifacts = artifactSnapshot(run, job, options);
  return {
    num: run.num ?? job?.num ?? null,
    at: preparedAt(run),
    stage: stageOf(run),
    blocker: blockerOf(run),
    questions,
    hash: sheetHash(questions, resume, artifacts),
    artifacts,
    resume,
    sent: run.submitted ? { at: run.submitted.at, evidence: run.submitted.evidence ?? null } : null,
  };
}
