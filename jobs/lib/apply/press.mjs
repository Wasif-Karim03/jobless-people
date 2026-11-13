// fill … --press <id> (scripts/apply/form.mjs): the step button the agent names, pressed, and the page waited for by
// what changes on it, so a page's fill, press and read back are one turn (November 1: 205 of 299 clicks were followed
// by a read). Never the form's submit control: that stays his Send's.

import { SITES, formFrame } from './sites.mjs';
import { scanForm } from './scan.mjs';

const pause = (ms) => new Promise(r => setTimeout(r, ms));

// Words a submit control goes by (modes/morrow.md: Submit, Send, Finish, Complete, Certify, Apply).
export const SUBMIT_WORDS = /\b(submit|send|apply|finish|complete|certify)\b/i;
// The button that moves a form to its next page.
export const FORWARD_WORDS = /^\s*(next|continue|next step|save (and|&) continue|save (and|&) next|proceed)\s*[>›»→]?\s*$/i;

// "Step 2 of 4": more steps after this one. A step's Submit there only moves on (his rule, November 1: iCIMS).
export function moreSteps(step) {
  const m = String(step || '').match(/\bstep (\d+)\s*(?:of|\/)\s*(\d+)/i);
  return !!m && Number(m[1]) < Number(m[2]);
}

// Whether a button with these words is the form's submit control. A site's own submit control is always it.
export const submitByWords = (words, step) => SUBMIT_WORDS.test(String(words || '')) && !moreSteps(step);

// A posting's own Apply, on a page with no field, opens the application and sends nothing (two sites were refused
// it, November 1); never on a site where a signed-in candidate's Apply is itself the application (November 1).
export const START_WORDS = /^\s*apply(\s+(now|online|here|today|for this (job|position|role)))?\s*$/i;
const APPLIES_AT_ONCE = /(^|\.)tcsapps\.com$/i;
const hostOf = (url) => { try { return new URL(url).hostname; } catch { return ''; } };
export const startsApplication = (words, fields, url) => START_WORDS.test(String(words || '')) && fields === 0 && !APPLIES_AT_ONCE.test(hostOf(url));

// The page's one forward button, by its words, enabled, not a submit; null when none or more than one.
export function forwardButton(view) {
  const hits = (view?.buttons || []).filter(b => !b.disabled && FORWARD_WORDS.test(b.words) && !SUBMIT_WORDS.test(b.words));
  return hits.length === 1 ? hits[0] : null;
}

// What a press is waited on: the address, the fields shown, dialogs and alerts, the headings and the step; and the
// page's size, which must hold still too (a spinner changes it, not the evidence).
function signature() {
  const shown = (el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden'; };
  const text = (el) => String(el.innerText || el.value || '').replace(/\s+/g, ' ').trim().slice(0, 200);
  const all = (sel) => [...document.querySelectorAll(sel)].filter(shown);
  const fields = all('input, select, textarea').filter(e => e.type !== 'hidden').map(e => `${e.tagName}:${e.type || ''}:${e.name || e.id || ''}`).join('|');
  const marks = all('[role=dialog], [role=alertdialog], dialog[open], [aria-modal=true], [role=alert]').map(text).join('|');
  const heads = all('h1, h2, h3, [aria-current]').map(text).join('|');
  // A list opened, a box ticked, a choice picked: form.mjs press on any control waits on these too.
  const lists = all('[role=listbox], [role=menu]').map(l => l.querySelectorAll('[role=option], [role=menuitem]').length).join(',');
  const state = all('input[type=checkbox], input[type=radio], [aria-expanded], [aria-pressed], [aria-checked]')
    .map(e => `${e.checked ? 1 : 0}${e.getAttribute('aria-expanded') || ''}${e.getAttribute('aria-pressed') || ''}${e.getAttribute('aria-checked') || ''}`).join('');
  return { href: location.href, key: `${fields}#${marks}#${heads}#${lists}#${state}`, size: document.body ? document.body.innerHTML.length : 0 };
}

async function signatureOf(page, frame) {
  const s = await frame.evaluate(signature);
  return { ...s, href: `${page.url()} ${s.href}` };
}

// Whether this element is the site's own submit control (lib/apply/sites.mjs), for the sites that name it.
async function siteSubmit(frame, button, ats) {
  const site = ats && ats !== 'generic' ? SITES[ats] : null;
  if (!site?.submitButton) return false;
  const sub = site.submitButton(frame);
  if (!(await sub.count().catch(() => 0))) return false;
  const handle = await button.elementHandle().catch(() => null);
  return !!handle && (await sub.first().evaluate((a, b) => a === b, handle).catch(() => false));
}

// press <id> in the form's frame, then wait until the page shows a change and holds still for `quiet`, at most `cap`.
// Returns { pressed: false, why, submit } when refused, else { pressed: true, words, changed, frame }; `frame` is the
// form's frame afterwards (an iCIMS frame reloads; resolve it again with formFrame when it went).
export async function pressStep(page, frame, id, { ats = null, step = '', cap = 10000, quiet = 500, every = 100 } = {}) {
  const button = frame.locator(`[data-apply-id="${id}"]`).first();
  if (!(await button.count().catch(() => 0))) return { pressed: false, why: `no control ${id} on this page (an id goes when the site redraws it): read it again with form.mjs page` };
  const words = await button.evaluate(e => String(e.innerText || e.value || e.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim()).catch(() => '');
  const fields = START_WORDS.test(words) ? (await frame.evaluate(scanForm, { root: null, view: true }).catch(() => null))?.fields?.length ?? -1 : -1;
  const start = startsApplication(words, fields, frame.url()) && !(await siteSubmit(frame, button, ats));
  if (!start && (submitByWords(words, step) || (await siteSubmit(frame, button, ats)))) {
    return { pressed: false, submit: true, words, why: `${id} "${words}" is the form's submit control: --press never presses it` };
  }
  const before = await signatureOf(page, frame);
  // Workday lays a click filter over its buttons: the click lands on the filter, as a person's does.
  await button.click({ timeout: 5000 }).catch(() => button.click({ force: true, timeout: 5000 }));
  const t0 = Date.now();
  let f = frame, changed = false, last = null, since = 0, gone = false;
  while (Date.now() - t0 < cap) {
    await pause(every);
    const now = await signatureOf(page, f).catch(() => null);
    if (!now) {
      // The frame went with a navigation: the page moved on; wait for the new one.
      changed = gone = true;
      await page.waitForLoadState('domcontentloaded', { timeout: Math.max(1, cap - (Date.now() - t0)) }).catch(() => {});
      f = page.mainFrame();
      last = null;
      continue;
    }
    if (!changed && (now.href !== before.href || now.key !== before.key)) changed = true;
    if (!changed) continue;
    if (last && now.href === last.href && now.key === last.key && now.size === last.size) {
      if (Date.now() - since >= quiet) break;
    } else { last = now; since = Date.now(); }
  }
  return { pressed: true, words, changed, gone, frame: f };
}

// The form's frame once the page holds still: its fields and buttons (their words, and whether they are enabled) the
// same for `quiet`, with a field or an enabled step or submit button among them; at most `cap`. A Workday step shows
// "Back to Job Posting" alone for seconds while it loads, and begin, page and replay read it at "0 controls" (two
// sites, November 1).
export async function settledFrame(page, { quiet = 500, cap = 8000, every = 150 } = {}) {
  const t0 = Date.now();
  let frame = page.mainFrame(), last = null, since = t0;
  for (;;) {
    frame = await formFrame(page).catch(() => page.mainFrame());
    const out = await frame.evaluate(scanForm, { root: null, view: true }).catch(() => null);
    const buttons = out?.view?.buttons || [];
    const key = out && `${frame.url()}#${out.fields.map(f => `${f.id}:${f.kind}:${f.label}`).join('|')}#${buttons.map(b => `${b.id}:${b.words}:${!!b.disabled}`).join('|')}`;
    const ready = !!out && (out.fields.length > 0 || buttons.some(b => !b.disabled && (FORWARD_WORDS.test(b.words) || SUBMIT_WORDS.test(b.words))));
    if (key !== last) { last = key; since = Date.now(); }
    else if (ready && Date.now() - since >= quiet) return frame;
    if (Date.now() - t0 >= cap) return frame;
    await pause(every);
  }
}
