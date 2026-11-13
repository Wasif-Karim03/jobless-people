// form.mjs replay <#>: a Send whose tab was gone puts the recorded pages back in one call, his sent answers first,
// pressing each page's step button, and stops where a page differs; the agent takes it from there (November 1: every
// Send refilled from page 1 by hand, 1.21M a run against 0.59M). Never the submit control (lib/apply/press.mjs).

import { basename } from 'path';
import { readPage } from './scan.mjs';
import { siteFor } from './sites.mjs';
import { fillPage, holds, recordKind } from './fill.mjs';
import { sameQuestion } from './kept.mjs';
import { pressStep, forwardButton, submitByWords, settledFrame } from './press.mjs';

const TWIN = / \((\d+)\)$/;
const norm = (s) => String(s || '').toLowerCase().replace(/\s+/g, ' ').trim();
const empty = (c) => (c.kind === 'checkbox' ? !c.value : !String(c.value ?? '').trim());
// A control of the recorded kind; an agent's own record may call a box text and a list radio.
const FAMILY = { textarea: 'text', radio: 'select' };
const family = (kind) => FAMILY[kind] || kind;
const sameKind = (c, kind) => !kind || family(recordKind(c.kind)) === family(kind);

// The control a recorded question is on this page: the nth of its label, as the record numbered twins ("Job Title (2)");
// under another label, only one of the recorded kind (yes/no lists went to the "To" date, November 1).
export function controlFor(controls, label, kind = null) {
  const want = String(label).replace(TWIN, '');
  const k = Number((String(label).match(TWIN) || [])[1] || 1) - 1;
  const same = controls.filter(c => c.label === want);
  return (same.length ? same : controls.filter(c => sameQuestion(c.label, want) && sameKind(c, kind)))[k] || null;
}

// Which recorded page this is: the one with the most of its questions here, at least half; -1 when none.
export function matchPage(pages, controls, done = new Set()) {
  let best = -1, score = 0;
  pages.forEach((p, i) => {
    const qs = (p.questions || []).filter(q => q.label);
    if (!qs.length || done.has(i)) return;
    const hit = qs.filter(q => controlFor(controls, q.label, q.kind)).length;
    if (hit && hit / qs.length >= 0.5 && hit / qs.length > score) { best = i; score = hit / qs.length; }
  });
  return best;
}

// A recorded answer as fill takes it: a box yes|no, his agreement ticked.
export function fillValue(q, sent) {
  const v = sent ?? q.value;
  if (v == null || String(v).trim() === '') return null;
  if (v === 'consent') return 'yes';
  if (q.kind === 'checkbox' && /^(checked|unchecked)$/i.test(String(v))) return /^checked$/i.test(String(v)) ? 'yes' : 'no';
  return String(v);
}

// A file is recorded by the name the page shows: the job's file of that name (`files`, absolute paths), else the name
// as it was (the name alone went to the repo root, November 1).
const fileFor = (value, files) => (value.startsWith('/') ? value : files.find(f => basename(f) === basename(value)) || value);

// What goes back on this page: each recorded answer (his sent one first) the page doesn't hold; the site's own only
// where its box is empty. `missing`: recorded questions not on the page.
export function itemsFor(page, controls, sent = [], files = []) {
  const items = [], missing = [];
  for (const q of page.questions || []) {
    // Twins stay apart: "Job Title" is never "Job Title (2)".
    const twins = (l) => l !== q.label && String(l).replace(TWIN, '') === q.label.replace(TWIN, '');
    const theirs = (sent.find(([l]) => l === q.label) || sent.find(([l]) => !twins(l) && sameQuestion(l, q.label)) || [])[1];
    let value = fillValue(q, theirs);
    if (value == null) continue;
    if (q.kind === 'file') value = fileFor(value, files);
    const c = controlFor(controls, q.label, q.kind);
    if (!c) { missing.push(q.label); continue; }
    if (q.source === 'form' && theirs == null && !empty(c)) continue;
    if (holds({ value: c.value }, value, c)) continue;
    items.push({ id: c.id, label: q.label, value });
  }
  return { items, missing };
}

// Required and empty here, and no question of the record: a field the site added since.
const unknownRequired = (pages, controls) => controls.filter(c => c.required && empty(c)
  && !pages.some(p => (p.questions || []).some(q => q.label.replace(TWIN, '') === c.label || (sameQuestion(q.label, c.label) && sameKind(c, q.kind)))));

// The submit control is on this page, as press tells it: by its words, or the site's own (lib/apply/sites.mjs).
const submitShown = async (frame, view, ats) => (view?.buttons || []).some(b => submitByWords(b.words, view.step))
  || (await siteFor(ats).submitButton(frame).count().catch(() => 0)) > 0;

// From the page the tab is on, as long as each page is one recorded. Returns { stop, page, log, … }: stop is end (every
// recorded page with questions is back: a page recorded with none, a sign-in or the review, is never matched; three
// forms reached their review and got "do it yourself", November 1), submit (the submit control
// shows after a page came back, with recorded pages the site never showed), unknown (a page the record lacks), refused,
// new, missing, unchanged, stayed (a press came back to a page already done: the site's errors), button (no step button
// known), or max.
export async function replayForm(page, run, { sent = [], files = [], ats = null, max = 15, press = {} } = {}) {
  const pages = run.agent?.pages || [];
  const done = new Set();
  const log = [];
  // Done: every page with questions back, else the submit control on the page; null when neither.
  const over = async (frame, view, submit = false) => {
    const left = pages.flatMap((p, k) => ((p.questions || []).some(q => q.label) && !done.has(k) ? [k + 1] : []));
    if (!left.length) return { stop: 'end' };
    if (!done.size || !(submit || (await submitShown(frame, view, ats)))) return null;
    log.push(...left.map(k => `page ${k}: not shown (the site kept or skipped it)`));
    return { stop: 'submit' };
  };
  for (let n = 0; n < max; n++) {
    const frame = await settledFrame(page);
    const { fields, view } = await readPage(frame);
    const back = matchPage(pages, fields);
    if (back >= 0 && done.has(back)) return { stop: 'stayed', page: back, log };
    const i = matchPage(pages, fields, done);
    if (i < 0) return { ...((await over(frame, view)) || { stop: 'unknown' }), log };
    done.add(i);
    const { items, missing } = itemsFor(pages[i], fields, sent, files);
    let after = fields;
    if (items.length) {
      const res = await fillPage(frame, items);
      const bad = res.results.filter(r => !r.ok);
      log.push(`page ${i + 1}: ${items.length - bad.length} of ${items.length} answer(s) put back`);
      if (bad.length) return { stop: 'refused', page: i, log, bad: bad.map(r => ({ label: r.item.label, why: r.why })) };
      after = res.after;
    } else log.push(`page ${i + 1}: as recorded`);
    if (missing.length) return { stop: 'missing', page: i, log, labels: missing };
    const added = unknownRequired(pages, after);
    if (added.length) return { stop: 'new', page: i, log, labels: added.map(c => c.label) };
    const want = pages[i].press;
    const button = (want && (view.buttons || []).find(b => !b.disabled && norm(b.words) === norm(want))) || forwardButton(view);
    if (!button) return { ...((await over(frame, view)) || { stop: 'button' }), page: i, log };
    const res = await pressStep(page, frame, button.id, { ats, step: view.step, ...press });
    if (res.submit) return { ...(await over(frame, view, true)), page: i, log };
    if (!res.pressed) return { stop: 'button', page: i, log, why: res.why };
    log.push(`pressed "${res.words}"`);
    if (!res.changed) return { stop: 'unchanged', page: i, log };
  }
  return { stop: 'max', log };
}
