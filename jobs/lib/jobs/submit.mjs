// What a press of the submit control came to (form.mjs outcome), and the helpers the sheet and begin
// read. The agent presses the control itself, only in a Send under his grant (modes/morrow.md); this
// records what the site said. Pure apart from what it is handed.

import { addStep, finishSteps } from './store.mjs';

// One answer, read twice: the same words whatever the case, spacing or punctuation ("$90,000" stays
// apart from "90000", and "1-2" from "12"). A list (skills) is the same in any order (October 28, #834).
const plain = (v) => String(v ?? '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const items = (v) => String(v ?? '').split(/[;|\n]/).map(plain).filter(Boolean).sort().join('|');
export const sameAnswer = (sent, now) => now != null && (sent === now || (sent !== 'consent' && now !== 'consent' && (plain(sent) === plain(now) || items(sent) === items(now))));

// The site refused in its own words with the form still there (#1843 Oracle: "The e-signature isn't
// valid"): a refusal, not an unknown send. Kept on the run; the last submit is no longer pending; his
// grant stays, so the agent can fix the field and press again.
export function recordRefusal(run, outcome, at = new Date().toISOString()) {
  (run.refusals ||= []).push({ at, errors: outcome.errors || [], url: outcome.url || null });
  delete run.pendingSubmit;
  return run.refusals.length;
}

// Refusals under one Send grant (his Send of grant.at).
export const clicksUnder = (run, grant) => (run.refusals || []).filter(r => Date.parse(r.at) >= (Date.parse(grant?.at || '') || 0)).length;

// The form open now holds a finished record of its own: every page recorded since it last loaded, up to its submit control.
export function warmForm(run) {
  const opened = Date.parse(run.formOpened || '');
  return !!(opened && run.agent?.finished && run.agent.pages?.length && Date.parse(run.agent.at) >= opened);
}

// "21:16", in the Mac's own time.
export const clock = (at) => { const d = new Date(at); return Number.isNaN(d.getTime()) ? '' : d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: false }); };

// What the site did, recorded on the run. outcome: readOutcome's { state, evidence, errors, url };
// grant: his Send (data/jobs/<num>/grant.json) or null; sent / refused: the agent's own reading where the
// page said nothing the reader knows (a receipt it saw, the site's words). Returns what the caller does
// next: { state, words, applied (the job becomes Applied in the store), dropGrant }.
export function settleOutcome(run, job, outcome, grant, { sent = null, refused = null, now = new Date().toISOString() } = {}) {
  let o = { ...outcome };
  if (sent) o = { state: 'submitted', evidence: sent, url: o.url ?? null };
  else if (refused) o = { state: 'invalid', errors: [refused], url: o.url ?? null };
  const m = (run.morrow ||= {});
  if (run.submitted) return { state: 'submitted', words: `already sent ${run.submitted.at}`, applied: false, dropGrant: true, already: true };
  (run.events ||= []).push({ at: now, type: 'submit', ...o });
  if (o.state === 'submitted') {
    run.submitted = { at: now, ...o, ...(grant ? { grant: grant.at || null } : { withoutSend: true }) };
    delete run.pendingSubmit;
    finishSteps(m);
    const words = grant ? `Sent the application under your Send of ${clock(grant.at)}` : 'Sent the application without your Send';
    addStep(m, { words, at: now });
    return { state: 'submitted', words, applied: true, dropGrant: true };
  }
  if (o.state === 'invalid') {
    recordRefusal(run, o, now);
    const words = `The site refused it: ${String(o.errors?.[0] || '').slice(0, 160)}`;
    addStep(m, { words, at: now });
    return { state: 'invalid', words, applied: false, dropGrant: false };
  }
  // A robot check, a code or a page that says nothing after the press: pending, and his grant stays, so
  // Send goes on once it is done (or the agent reads the page and says what it saw: --sent, --refused).
  run.pendingSubmit = { at: now, ...o };
  const human = o.state === 'needs-human' || o.state === 'needs-code';
  return { state: human ? o.state : 'unknown', words: o.evidence || 'the site said nothing the reader knows', applied: false, dropGrant: false };
}
