// tests/morrow-outcome.test.mjs — what a press of the submit control came to (lib/jobs/submit.mjs settleOutcome):
// sent under their Send or without it, refused in the site's words, theirs to do, or unknown.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { settleOutcome, clock } from '../lib/jobs/submit.mjs';

const NOW = '2026-10-29T15:20:00.000Z';
const job = { num: 7 };
const grant = { sheet: 'a'.repeat(64), at: '2026-10-29T15:10:00.000Z' };
const fresh = () => ({ num: 7, events: [], morrow: { steps: [{ words: 'Filled in every page, up to the submit control', state: 'now' }] } });

test('submitted under their Send: recorded with the grant, Applied, the grant goes', () => {
  const run = fresh();
  const s = settleOutcome(run, job, { state: 'submitted', evidence: 'Thank you for applying', url: 'u' }, grant, { now: NOW });
  assert.deepEqual(s, { state: 'submitted', words: `Sent the application under your Send of ${clock(grant.at)}`, applied: true, dropGrant: true });
  assert.deepEqual(run.submitted, { at: NOW, state: 'submitted', evidence: 'Thank you for applying', url: 'u', grant: grant.at });
  assert.equal(run.morrow.steps.at(-1).words, s.words);
  assert.equal(run.events.at(-1).type, 'submit');
});

test('submitted with no Send standing: still recorded, in words that say so', () => {
  const run = fresh();
  const s = settleOutcome(run, job, { state: 'submitted', evidence: 'Application received' }, null, { now: NOW });
  assert.equal(s.words, 'Sent the application without your Send');
  assert.equal(run.submitted.withoutSend, true);
  assert.equal(run.submitted.grant, undefined);
  assert.equal(s.applied, true);
});

test('--sent: the agent\'s reading, or a receipt in their mail, overrides what the page reader saw', () => {
  const run = fresh();
  const s = settleOutcome(run, job, { state: 'unknown', url: 'u' }, grant, { sent: 'Thank you (from jobs@eta.com)', now: NOW });
  assert.equal(s.state, 'submitted');
  assert.deepEqual([run.submitted.evidence, run.submitted.url], ['Thank you (from jobs@eta.com)', 'u']);
});

test('already sent: nothing recorded twice, the grant goes', () => {
  const run = { ...fresh(), submitted: { at: '2026-10-29T15:00:00.000Z' } };
  const s = settleOutcome(run, job, { state: 'submitted' }, grant, { now: NOW });
  assert.deepEqual([s.state, s.already, s.applied, s.dropGrant], ['submitted', true, false, true]);
  assert.equal(run.events.length, 0);
});

test('refused in the site\'s words: a refusal, the grant stays, and --refused is the agent\'s reading', () => {
  const run = { ...fresh(), pendingSubmit: { state: 'unknown' } };
  let s = settleOutcome(run, job, { state: 'invalid', errors: ["The e-signature isn't valid."], url: 'u' }, grant, { now: NOW });
  assert.deepEqual(s, { state: 'invalid', words: "The site refused it: The e-signature isn't valid.", applied: false, dropGrant: false });
  assert.equal(run.pendingSubmit, undefined);
  assert.equal(run.refusals.length, 1);
  assert.equal(run.submitted, undefined);
  s = settleOutcome(run, job, { state: 'unknown' }, grant, { refused: 'Phone is invalid', now: NOW });
  assert.equal(s.state, 'invalid');
  assert.deepEqual(run.refusals.at(-1).errors, ['Phone is invalid']);
});

test('a robot check or a code after the press is theirs; the grant stays and the send is pending', () => {
  for (const state of ['needs-human', 'needs-code']) {
    const run = fresh();
    const s = settleOutcome(run, job, { state, evidence: 'bot-check challenge is showing' }, grant, { now: NOW });
    assert.deepEqual([s.state, s.applied, s.dropGrant], [state, false, false]);
    assert.equal(run.pendingSubmit.state, state);
  }
});

test('a page that says nothing the reader knows: unknown, pending, the grant stays', () => {
  const run = fresh();
  const s = settleOutcome(run, job, { state: 'unknown', url: 'u' }, grant, { now: NOW });
  assert.deepEqual(s, { state: 'unknown', words: 'the site said nothing the reader knows', applied: false, dropGrant: false });
  assert.equal(run.pendingSubmit.at, NOW);
  assert.equal(run.submitted, undefined);
});
