// Set a page's controls to the agent's answers and read them back (form.mjs fill). The agent decides every
// value; this puts it on the page the way a person would (real keystrokes; a dropdown opened and its option
// picked by its words) and reports what the page holds afterwards. It presses no button that is not an option
// of a question: Next, Save and the submit control stay the agent's, and a password box is never a control here.

import { basename, join } from 'path';
import { scanPage, accessibleName } from './scan.mjs';
import { chooseOption, normQuestion } from './answers.mjs';
import { ROOT, detectAts } from './jobs.mjs';
import { confinedUpload, uploadFile } from './upload.mjs';
import { siteFor } from './sites.mjs';

const pause = (ms) => new Promise(r => setTimeout(r, ms));
const byId = (frame, id) => frame.locator(`[data-apply-id="${id}"]`).first();
const optLoc = (frame, id, i) => frame.locator(`[data-apply-opt="${id}:${i}"]`).first();
const keyboard = (frame) => (typeof frame.page === 'function' ? frame.page() : frame).keyboard;
const norm = (s) => String(s ?? '').toLowerCase().replace(/\s+/g, ' ').trim();
const YES = /^(yes|y|true|on|checked|ticked|tick|check|agree)$/i;
const NO = /^(no|n|false|off|unchecked|untick|uncheck|none)$/i;

// Typed so a site's own key handlers see it (a fill alone reads empty on some), then checked.
export async function typeInto(box, value) {
  await box.click();
  await box.fill('');
  const head = value.length > 200 ? value.slice(0, -20) : '';
  if (head) await box.fill(head);
  await box.pressSequentially(value.slice(head.length), { delay: 15 });
  if ((await box.inputValue()) !== value) await box.fill(value);
  return (await box.inputValue()) === value;
}

// The record's kind for a scanned control (record.mjs keeps text, textarea, select, radio, checkbox, date, file).
export const recordKind = (kind) => ({ email: 'text', tel: 'text', url: 'text', number: 'text', combobox: 'select', checkboxes: 'checkbox', buttons: 'radio' })[kind] || kind;

// The control an item names: by the id the last page listing gave, then its label as shown, then the label
// normalized, then the one label that begins with it (or that it begins with).
export function findControl(controls, item) {
  if (item.id) { const c = controls.find(x => x.id === item.id); if (c) return c; }
  const label = String(item.label || '').trim();
  if (!label) return null;
  const n = normQuestion(label);
  const starts = controls.filter(c => { const m = normQuestion(c.label); return m && n && (m.startsWith(n) || n.startsWith(m)); });
  return controls.find(c => c.label === label) || controls.find(c => normQuestion(c.label) === n) || (starts.length === 1 ? starts[0] : null);
}

// A date the page's own box takes: YYYY-MM-DD as given, MM/DD/YYYY and MM/YYYY (the first of the month) turned.
export function isoDate(value) {
  const s = String(value || '').trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  let m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (m) return `${m[3]}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`;
  m = s.match(/^(\d{1,2})\/(\d{4})$/);
  if (m) return `${m[2]}-${m[1].padStart(2, '0')}-01`;
  return null;
}

const want = (value) => (YES.test(String(value).trim()) ? { yes: true } : NO.test(String(value).trim()) ? { no: true } : { text: String(value) });

// The option an answer names: the one with its exact words; else, for a yes or a no, the one that means it
// ("Yes, I am"); else the one that begins with or holds the words ("ON" is Ontario, not a yes). -1 for none.
export function pickOption(options, value) {
  const t = norm(value);
  let i = (options || []).findIndex(o => norm(o) === t);
  if (i < 0 && (YES.test(t) || NO.test(t))) i = chooseOption(options, want(value));
  if (i < 0) i = chooseOption(options, { text: String(value) });
  return i;
}

// A date's parts, { m, d?, y }, from YYYY-MM-DD, MM/DD/YYYY, MM/YYYY, M/D/YYYY or M/YYYY; null otherwise.
export function dateParts(value) {
  const s = String(value || '').trim();
  let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})$/);
  if (m) return { y: +m[1], m: +m[2], d: +m[3] };
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/);
  if (m) return { m: +m[1], d: +m[2], y: +m[3] };
  m = s.match(/^(\d{1,2})\/(\d{4})$/);
  if (m) return { m: +m[1], y: +m[2] };
  m = s.match(/^(\d{4})-(\d{1,2})$/);
  if (m) return { y: +m[1], m: +m[2] };
  return null;
}
const sameDate = (a, b) => !!a && !!b && a.y === b.y && a.m === b.m && (a.d == null || b.d == null || a.d === b.d);

// Does the page now hold the answer? A choice by the picked option's whole words (Male is not Female, No is
// not None of the above), ticked boxes as the same set, a phone by its digits, a date by its digits, a file
// by its name, a box by its state.
export function holds(now, value, control) {
  if (!now) return false;
  const v = String(value ?? '').trim();
  const shown = String(now.value ?? '');
  const parts = (s) => String(s ?? '').split(/\s*;\s*/).map(norm).filter(Boolean);
  switch (control.kind) {
    case 'checkbox': return now.value === !NO.test(v);
    case 'checkboxes': { const have = parts(shown), wanted = parts(control.picked ?? v); return have.length === wanted.length && wanted.every(w => have.includes(w)); }
    case 'file': return !!shown && norm(shown).includes(norm(v.split('/').pop()));
    case 'date': return shown.replace(/\D/g, '') === v.replace(/\D/g, '') || (isoDate(v) != null && shown === isoDate(v)) || sameDate(dateParts(shown), dateParts(v));
    case 'select': case 'combobox': case 'radio': case 'buttons': {
      const opt = control.picked != null ? norm(control.picked) : norm(v);
      const got = norm(shown).replace(/\s*\brequired$/, '');
      return !!opt && !!got && (got === opt || got.startsWith(`${opt} `));
    }
    default: return (control?.rich && shown.replace(/\s+/g, ' ').trim() === v.replace(/\s+/g, ' ').trim()) || shown.trim() === v || (/\d/.test(v) && shown.replace(/\D/g, '') === v.replace(/\D/g, '') && shown.replace(/\D/g, '').length > 0);
  }
}

// A TinyMCE editor: the body of the frame inside it, typed into as a person does.
async function setRich(frame, c, value) {
  const body = byId(frame, c.id).frameLocator('iframe').first().locator('body');
  await body.click({ timeout: 5000 });
  await body.fill(String(value));
  return { ok: true };
}

async function setText(frame, c, value) {
  if (c.rich) return setRich(frame, c, value);
  const el = byId(frame, c.id);
  await el.scrollIntoViewIfNeeded().catch(() => {});
  if (c.maxLength && String(value).length > c.maxLength) return { ok: false, why: `the box takes ${c.maxLength} characters; shorten it` };
  if (await typeInto(el, String(value)).catch(() => false)) return { ok: true };
  // A box that takes digits only kept "90" of "90K" (October 31): the thousands typed out.
  const k = String(value).trim().match(/^\$?\s*(\d+(?:\.\d+)?)\s*k$/i);
  const n = k && String(Math.round(Number(k[1]) * 1000));
  if (n && (await typeInto(el, n).catch(() => false))) return { ok: true, picked: n };
  // A box that is a list (ADP's State / Territory, November 1: read as text, no options): open it, pick by words.
  // Only a box that can't be typed in or says it opens one: a month box once opened TinyMCE's menus.
  const list = await el.evaluate(e => e.readOnly || !!e.getAttribute('aria-haspopup') || !!e.getAttribute('aria-controls')).catch(() => false);
  const opened = list && (await openList(frame, el));
  if (opened) return opened.pick(value);
  return { ok: false, why: `the box holds "${await el.inputValue().catch(() => '')}"` };
}

// Workday's date boxes: the digits, typed slowly into the month box, walk on into the day and year boxes. The
// value may come as YYYY-MM-DD, MM/DD/YYYY or MM/YYYY; the field has two boxes (month, year) or three.
async function setWorkdayDate(frame, c, value) {
  const p = dateParts(value);
  if (!p) return { ok: false, why: 'a date as MM/YYYY or MM/DD/YYYY' };
  const two = (n) => String(n).padStart(2, '0');
  const digits = c.parts === 2 ? `${two(p.m)}${p.y}` : `${two(p.m)}${two(p.d ?? 1)}${p.y}`;
  const el = byId(frame, c.id);
  await el.scrollIntoViewIfNeeded().catch(() => {});
  // The boxes emptied first: a second date typed over a held one would run on.
  const boxes = el.locator('xpath=ancestor::*[starts-with(@data-automation-id,"formField-")][1]').locator('input[data-automation-id^="dateSection"]');
  for (const b of await boxes.all().catch(() => [])) await b.fill('').catch(() => {});
  // Focused, not clicked: Workday draws the digits over the box, and a click on it waits out its timeout (#1925).
  await el.focus().catch(() => el.click({ force: true }));
  await keyboard(frame).type(digits, { delay: 80 });
  await pause(300);
  return { ok: true };
}

async function setDate(frame, c, value) {
  if (c.workday) return setWorkdayDate(frame, c, value);
  const el = byId(frame, c.id);
  const type = await el.getAttribute('type');
  if (type === 'date') {
    const iso = isoDate(value);
    if (!iso) return { ok: false, why: 'a date as YYYY-MM-DD or MM/DD/YYYY' };
    await el.fill(iso);
    return { ok: true };
  }
  // A month box takes YYYY-MM only (a graduation month, November 1: 05/2026 left it empty).
  if (type === 'month') {
    const p = dateParts(value);
    if (!p) return { ok: false, why: 'a date as MM/YYYY' };
    await el.fill(`${p.y}-${String(p.m).padStart(2, '0')}`);
    return { ok: true };
  }
  return setText(frame, c, value);
}

async function setSelect(frame, c, value) {
  const idx = pickOption(c.options, value);
  if (idx < 0) return { ok: false, why: 'no such option', options: c.options };
  await byId(frame, c.id).selectOption({ label: c.options[idx] });
  return { ok: true, picked: c.options[idx] };
}

// The options a dropdown shows once opened: its own list (aria-controls) or whatever option list is visible.
async function shownOptions(frame, el) {
  const listId = (await el.getAttribute('aria-controls').catch(() => null)) || (await el.getAttribute('aria-owns').catch(() => null));
  const scope = listId ? frame.locator(`[id="${listId}"] [role="option"], [id="${listId}"] li`) : frame.locator('[role="option"]:visible, [role="menuitem"]:visible');
  try { await scope.first().waitFor({ state: 'visible', timeout: 2500 }); } catch { return { scope, texts: [] }; }
  let texts = (await scope.evaluateAll(els => els.map(e => (e.innerText || '').trim() || e.getRootNode().host?.innerText || ''))).map(t => t.replace(/\s+/g, ' ').trim());
  // Options whose words sit in a shadow root read empty (SmartRecruiters' Gender and Race, October 31): their
  // names as Playwright reads them.
  if (texts.some(t => !t)) texts = await Promise.all(texts.map(async (t, i) => t || (await accessibleName(scope.nth(i))) || ''));
  return { scope, texts };
}

// A list opened by clicks (up to `tries`) and its option clicked by its words, as a person picks one; null when no
// option shows.
async function openList(frame, el, tries = 1) {
  let shown = { texts: [] };
  for (let i = 0; i < tries && !shown.texts.length; i++) {
    await el.click({ timeout: 3000 }).catch(() => el.click({ force: true, timeout: 3000 }).catch(() => {}));
    await pause(400);
    shown = await shownOptions(frame, el);
  }
  if (!shown.texts.length) return null;
  return {
    pick: async (value) => {
      const idx = pickOption(shown.texts, value);
      if (idx < 0) { await keyboard(frame).press('Escape').catch(() => {}); return { ok: false, why: 'no such option', options: shown.texts.slice(0, 40) }; }
      await shown.scope.nth(idx).click({ timeout: 3000 });
      await pause(400);
      return { ok: true, picked: shown.texts[idx], options: shown.texts.slice(0, 40) };
    },
  };
}

// What a list control shows once picked: Workday's prompt pills, a box's text, or a button's words.
async function shownValue(el) {
  return el.evaluate(e => {
    const box = e.closest('[data-automation-id^="formField-"]') || e.parentElement || e;
    const pills = [...box.querySelectorAll('[data-automation-id="selectedItem"]')].map(p => (p.innerText || '').trim()).filter(Boolean);
    if (pills.length) return pills.join('; ');
    return e.tagName === 'INPUT' || e.tagName === 'TEXTAREA' ? e.value : (e.innerText || '').trim();
  }).catch(() => '');
}

// A dropdown: opened, then its option picked by its words. A box one types in (a search, react-select) gets the
// words typed and Enter when the match leads the list, else the match clicked. A list button gets its option
// clicked, as a person does; on Workday the keyboard goes first: clicking an option inside a Workday list has
// crashed the page (modes/apply.md, July), so there the option's words go in as type-ahead (a list) or typed
// whole (a search prompt), then Enter. When the control then shows something else (a search prompt left empty,
// #1711, October 30), the option is clicked after all, as the agents do by hand on today's tenants.
async function setCombobox(frame, c, value) {
  const el = byId(frame, c.id);
  const kb = keyboard(frame);
  await el.scrollIntoViewIfNeeded().catch(() => {});
  if (siteFor(detectAts(frame.url())).clickLists) {
    const opened = await openList(frame, el, 2);
    return opened ? opened.pick(value) : { ok: false, why: 'the list showed no options' };
  }
  // Workday draws a display over its button: a plain click can wait out its timeout (Country Phone Code, #1925).
  await el.click({ timeout: 3000 }).catch(() => el.click({ force: true }));
  const typeable = await el.evaluate(e => e.tagName === 'INPUT' || e.tagName === 'TEXTAREA' || e.isContentEditable).catch(() => false);
  const text = String(value);
  if (typeable) {
    await el.fill('').catch(() => {});
    await el.pressSequentially(text, { delay: 30 });
    await pause(c.prompt ? 1500 : 800);
  } else {
    await pause(350);
  }
  let { scope, texts } = await shownOptions(frame, el);
  let idx = pickOption(texts, value);
  if (idx < 0 && typeable && texts.length) {
    // The typed words filtered the match out (a short form of it): the full list, then.
    await el.fill('').catch(() => {});
    await pause(500);
    ({ scope, texts } = await shownOptions(frame, el));
    idx = pickOption(texts, value);
  }
  if (idx < 0) {
    await kb.press('Escape').catch(() => {});
    return { ok: false, why: texts.length ? 'no such option' : 'the list showed no options', options: texts.slice(0, 40) };
  }
  const picked = texts[idx];
  if (typeable && idx === 0) await kb.press('Enter');
  else if (c.workday) {
    if (typeable) {
      // The match is not first: typed whole, it leads the list.
      await el.fill('').catch(() => {});
      await el.pressSequentially(picked.slice(0, 80), { delay: 30 });
      await pause(1200);
    } else {
      await kb.type(picked.slice(0, 60), { delay: 35 });
      await pause(250);
    }
    await kb.press('Enter');
    await pause(400);
    if (!holds({ value: await shownValue(el) }, picked, { ...c, picked })) {
      await el.click({ timeout: 3000 }).catch(() => el.click({ force: true }));
      const again = await shownOptions(frame, el);
      const j = again.texts.indexOf(picked);
      if (j >= 0) await again.scope.nth(j).click({ timeout: 3000 }).catch(() => {});
      else await kb.press('Escape').catch(() => {});
    }
  } else await scope.nth(idx).click();
  await pause(400);
  return { ok: true, picked, options: texts.slice(0, 40) };
}

// Click a radio or checkbox the way a person does. A box one can see is clicked itself: Workday's boxes take a
// real click on the box only, the text beside them is no label, and a forced or scripted click flips the DOM
// without Workday's handler seeing it (October 30: fill read the box as
// held, the page said "please check one of the boxes"). A hidden box is clicked through its visible label, the
// element that names it, or a wrapper that holds no other option (a shared wrapper's middle is another option);
// force-checking a hidden input can flip the DOM without the site's handler seeing it (Ashby called checked
// radios missing). The site gets a moment to redraw before each read.
async function clickChoice(frame, opt, on = true) {
  const holds = async (ms = 250) => { await pause(ms); return (await opt.isChecked().catch(() => !on)) === on; };
  if ((await opt.isChecked().catch(() => !on)) === on) return true;
  const box = await opt.boundingBox().catch(() => null);
  const shown = !!box && box.width >= 8 && box.height >= 8;
  // On Workday only a real click counts: a forced or scripted one is the DOM alone.
  const workday = await opt.evaluate(e => !!e.closest('[data-automation-id^="formField-"]')).catch(() => false);
  if (shown) {
    await opt.click({ timeout: 3000 }).catch(() => {});
    // Workday can show the click late: clicked again, forced and scripted before then, a box
    // (October 31) read as held while Workday's own state was empty. Waited for, then one more real click there.
    if (await holds() || await holds(500)) return true;
    if (workday) { await opt.click({ timeout: 3000 }).catch(() => {}); return (await holds()) || holds(500); }
  }
  const target = await opt.evaluateHandle(el => {
    const lab = el.labels && [...el.labels].find(l => l.getBoundingClientRect().width > 0);
    if (lab) return lab;
    const by = (el.getAttribute('aria-labelledby') || '').split(/\s+/).map(id => document.getElementById(id)).find(Boolean);
    if (by) return by;
    const p = el.parentElement;
    return p && p.querySelectorAll('input').length === 1 ? p : null;
  });
  const el = target.asElement();
  if (el) await el.click({ timeout: 3000 }).catch(() => {});
  else if (!shown) await opt.click({ force: true, timeout: 3000 }).catch(() => {});
  if (await holds()) return true;
  if (workday) return false;
  try { if (on) await opt.check({ force: true, timeout: 3000 }); else await opt.uncheck({ force: true, timeout: 3000 }); } catch { /* checked below */ }
  if (await holds()) return true;
  await opt.evaluate(e => e.click()).catch(() => {});
  return holds();
}

async function setChoice(frame, c, value) {
  const idx = pickOption(c.options, value);
  if (idx < 0) return { ok: false, why: 'no such option', options: c.options };
  const opt = optLoc(frame, c.id, idx);
  if (c.kind === 'buttons') {
    // A Yes/No button pair can look pressed while the form's state is empty; going through the other first
    // makes a real change.
    const other = c.options.findIndex((_, i) => i !== idx);
    if (other >= 0) { await optLoc(frame, c.id, other).click(); await pause(200); }
    await opt.click();
    return { ok: true, picked: c.options[idx] };
  }
  if (!(await clickChoice(frame, opt))) return { ok: false, why: 'the option did not take' };
  return { ok: true, picked: c.options[idx] };
}

async function setChoices(frame, c, value) {
  const words = Array.isArray(value) ? value : String(value).split(/\s*;\s*/).filter(Boolean);
  const picked = [];
  for (const w of words) {
    const idx = chooseOption(c.options, { text: w });
    if (idx < 0) return { ok: false, why: `no option "${w}"`, options: c.options };
    if (!(await clickChoice(frame, optLoc(frame, c.id, idx)))) return { ok: false, why: `"${w}" did not take` };
    picked.push(c.options[idx]);
  }
  return { ok: true, picked: picked.join('; ') };
}

async function setFile(frame, c, value) {
  const rel = String(value);
  const stored = rel.startsWith('/') ? rel : join(ROOT, rel);
  // A store file goes up under his name (lib/apply/upload.mjs), never as resume.pdf.
  const m = stored.match(/[\\/]jobs[\\/](\d+)[\\/](resume|letter)\.pdf$/);
  const kind = m && (m[2] === 'resume' ? 'resume' : 'coverLetter');
  // The source is confined before it is copied: a job-shaped path outside the jobs is refused here.
  if (kind && !confinedUpload(stored, { root: ROOT })) throw new Error(`not one of the job's files: ${basename(stored)}`);
  const abs = (kind && uploadFile({ num: Number(m[1]), [kind]: stored }, kind, ROOT)) || stored;
  // Only the job's own files or their upload copies go up, by their real path (a symlink can't lead out).
  const safe = confinedUpload(abs, { root: ROOT });
  if (!safe) throw new Error(`not one of the job's files: ${basename(abs)}`);
  const el = byId(frame, c.id);
  await el.setInputFiles(safe);
  // Workday names the file only once its upload is done: read back before that it was "not set" (five
  // sites, October 31). Up to 15 s for the name there.
  if (await el.evaluate(e => !!e.closest('[data-automation-id]')).catch(() => false)) {
    await frame.waitForFunction((n) => (document.body?.innerText || '').includes(n), abs.split('/').pop(), { timeout: 15000 }).catch(() => {});
  }
  await pause(1500); // some sites (Ashby) redraw the whole form after an upload
  return { ok: true };
}

// One control set to one value. Returns { ok, why?, options?, picked? }.
export async function setControl(frame, c, value) {
  switch (c.kind) {
    case 'file': return setFile(frame, c, value);
    case 'date': return setDate(frame, c, value);
    case 'select': return setSelect(frame, c, value);
    case 'combobox': return setCombobox(frame, c, value);
    case 'radio': case 'buttons': return setChoice(frame, c, value);
    case 'checkboxes': return setChoices(frame, c, value);
    case 'checkbox': { const on = !NO.test(String(value).trim()); return { ok: await clickChoice(frame, byId(frame, c.id), on), picked: on }; }
    default: return setText(frame, c, value);
  }
}

const empty = (c) => (c.kind === 'checkbox' ? !c.value : !String(c.value ?? '').trim());

// The agent's items, [{label | id, value, source?, unsure?}], put on the page one by one, then the page read
// back. Returns { results: [{ item, control?, ok, why?, options?, now, error? }], after, open }: `after` is the
// page as it stands, `open` its required controls still empty.
export async function fillPage(frame, items, { root = null } = {}) {
  // A covered or frozen control fails in 8 s, not Playwright's 30 (a page of them would eat the run).
  const pg = typeof frame.page === 'function' ? frame.page() : frame;
  if (typeof pg.setDefaultTimeout === 'function') pg.setDefaultTimeout(8000);
  let controls = await scanPage(frame, root);
  const results = [];
  let stale = false;
  for (const item of items) {
    if (stale) { controls = await scanPage(frame, root); stale = false; }
    const control = findControl(controls, item);
    if (!control) {
      const near = controls.map(c => c.label).filter(Boolean).slice(0, 30);
      results.push({ item, ok: false, why: 'no such control on this page', near });
      continue;
    }
    if (item.value == null || String(item.value).trim() === '') { results.push({ item, control, ok: false, why: 'no value' }); continue; }
    let res;
    try {
      // The site redrew it since the page was read, and its tags went: read again, the same control by its label
      // (a Phenom radio, November 1: 8 s waiting on an option that was no longer there).
      if (!(await byId(frame, control.id).count().catch(() => 0))) {
        controls = await scanPage(frame, root);
        Object.assign(control, findControl(controls, { label: control.label }) || {});
      }
      res = await setControl(frame, control, item.value);
    } catch (err) {
      const msg = String(err?.message || err).split('\n')[0].slice(0, 160);
      res = { ok: false, why: msg };
      if (/detached|not attached|timeout/i.test(msg)) stale = true;
    }
    if (control.kind === 'file' || res.ok === false && /detached/i.test(res.why || '')) stale = true;
    const seen = res.options?.length && !control.options?.length ? { options: res.options } : {};
    results.push({ item, control: { ...control, ...seen, ...(res.picked != null ? { picked: res.picked } : {}) }, ok: !!res.ok, ...(res.why ? { why: res.why } : {}), ...(res.options && !res.ok ? { options: res.options } : {}) });
  }
  const after = await scanPage(frame, root);
  // A control redrawn by the site has a new id: it is read back by its label and its place among the controls
  // of that label (Workday's job blocks each have a Company and a Location), not the first of them.
  const place = (list, control) => list.filter(c => c.label === control.label).findIndex(c => c.id === control.id);
  for (const r of results) {
    if (!r.control) continue;
    const k = place(controls, r.control);
    const now = after.find(c => c.id === r.control.id) || (k >= 0 ? after.filter(c => c.label === r.control.label)[k] : null) || findControl(after, { label: r.control.label });
    let seen = now;
    // An upload whose box went (Workday's Autofill with Resume shows the file and a Delete button in its place;
    // 4 reports November 1): the page naming the file holds it.
    if (r.ok && r.control.kind === 'file' && !now) {
      const name = String(r.item.value).split('/').pop();
      if ((await frame.evaluate(() => document.body?.innerText || '').catch(() => '')).includes(name)) seen = { value: name };
    }
    // A list that keeps its pick in the words it shows, its own box empty (iBegin's Current Country, November 1).
    if (r.ok && now && r.control.kind === 'combobox' && r.control.picked && !holds(now, r.control.picked, r.control)) {
      const words = await byId(frame, now.id).evaluate(e => (e.parentElement?.closest('[class*="select" i], [class*="dropdown" i], [role="combobox"]') || e.parentElement || e).innerText || '').catch(() => '');
      if (String(words).split('\n').some(l => norm(l) === norm(r.control.picked))) seen = { ...now, value: r.control.picked };
    }
    r.now = seen ? seen.value : null;
    if (now?.error) r.error = now.error;
    if (r.ok && !holds(seen, r.control.picked ?? r.item.value, r.control)) { r.ok = false; r.why = r.why || `the page holds "${r.now ?? ''}"`; }
  }
  const open = after.filter(c => c.required && empty(c));
  return { results, after, open };
}
