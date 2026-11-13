// Your answers (decisions "Your answers", §2 Learning, §10 #7): everything every application draws
// from, in data/answers.json. A file write, never a model call. The agent reads it in the
// brief (lib/apply/brief.mjs); the phone shows and changes it through the `answers` message and the `answer` act.
//
//   { items: [{ id, key, group, name, value, rule, at, tidied? }],  tidied: { from: [old items], until }
//     removed: [{ ...item, removedAt }],  noMerge: [key],  rule: { id, words, at },  tidyAt }

import { createHash } from 'crypto';
import { join } from 'path';
import { ROOT } from '../apply/jobs.mjs';
import { paths } from '../root.mjs';
import { normQuestion } from '../apply/answers.mjs';
import { readJson, writeJson } from './store.mjs';
import { withStore } from '../store/write.mjs';

export const answersFile = (root = ROOT) => paths(root).answers;
const WEEK = 7 * 86400000;
const nowIso = () => new Date().toISOString();

export function loadStore(root = ROOT) {
  const s = readJson(answersFile(root), null) || {};
  return { items: [], removed: [], noMerge: [], ...s };
}
const save = (store, root) => writeJson(answersFile(root), store);

// Every change reads and writes answers.json under the store's lock, so writers at once lose nothing.
// The companion watches answers.json itself, so the jobs stamp isn't touched.
const locked = (fn, at) => (...args) => withStore(args[at]?.root || ROOT, () => ({ wrote: false, value: fn(...args) })).value;
export const setAnswer = locked(setAnswerUnlocked, 2);
export const addRule = locked(addRuleUnlocked, 1);
export const remember = locked(rememberUnlocked, 1);
export const changeAnswer = locked(changeAnswerUnlocked, 3);
export const applyTidy = locked(applyTidyUnlocked, 1);

const idOf = (prefix, text) => `${prefix}-${createHash('sha256').update(String(text)).digest('hex').slice(0, 10)}`;
const ABOUT = /\b(name|email|e-?mail|phone|address|city|pronouns?|linkedin|github|website|portfolio|birth|gender|location)\b/i;
export const groupOf = (name, rule = false) => (rule ? 'rules' : ABOUT.test(name) ? 'about' : 'work');

// "Salary: 95,000 to 110,000 CAD" and the question text both match the same item.
export const keyOf = (name) => normQuestion(name);

function find(store, id) {
  return store.items.find(i => i.id === id) || null;
}

// A new answer, or a new value for the one the name already has.
function setAnswerUnlocked(name, value, { root = ROOT, now = nowIso() } = {}) {
  const store = loadStore(root);
  const key = keyOf(name);
  let item = store.items.find(i => !i.rule && i.key === key);
  if (item) Object.assign(item, { value: String(value), at: now });
  else {
    item = { id: idOf('a', key), key, group: groupOf(name), name: String(name).trim(), value: String(value), rule: false, at: now };
    store.items.push(item);
    store.removed = store.removed.filter(r => r.id !== item.id);
  }
  save(store, root);
  return item;
}

// A rule in words ("Warmer, and mention the Toronto team"): applies to every application after it.
function addRuleUnlocked(words, { root = ROOT, now = nowIso(), applies = true } = {}) {
  const store = loadStore(root);
  const text = String(words).trim();
  const id = idOf('r', keyOf(text));
  let item = find(store, id);
  if (!item) {
    item = { id, key: keyOf(text), group: 'rules', name: text, value: '', rule: true, at: now };
    store.items.push(item);
  }
  if (applies) store.rule = { id, words: text, at: now };
  save(store, root);
  return item;
}

// A note ticked Remember this. On a question: an answer when he typed one, else a rule that names it.
function rememberUnlocked({ label, text, value }, { root = ROOT, now = nowIso() } = {}) {
  if (label && value != null && String(value).trim()) return setAnswer(label, value, { root, now });
  const item = addRule(label ? `${label}: ${text}` : text, { root, now });
  if (label) {
    // A newer note on the same question takes the older one's place; the older can be brought back.
    const store = loadStore(root);
    const olds = store.items.filter(i => i.rule && i.id !== item.id && i.name.startsWith(`${label}: `));
    if (olds.length) {
      store.items = store.items.filter(i => !olds.includes(i));
      store.removed.push(...olds.map(o => ({ ...o, removedAt: now })));
      save(store, root);
    }
  }
  return item;
}

// Change, delete, restore or untidy one item. Returns { ok, why? }.
function changeAnswerUnlocked(id, op, value, { root = ROOT, now = nowIso() } = {}) {
  const store = loadStore(root);
  if (op === 'set') {
    const item = find(store, id);
    if (!item) return { ok: false, why: 'That answer isn\'t in Your answers.' };
    if (typeof value !== 'string') return { ok: false, why: 'There is no new value.' };
    Object.assign(item, item.rule ? { name: value.trim(), key: keyOf(value), value: '' } : { value }, { at: now });
    delete item.tidied;
    if (store.rule?.id === id) store.rule.words = item.name;
  } else if (op === 'delete') {
    const i = store.items.findIndex(x => x.id === id);
    if (i < 0) return store.removed.some(r => r.id === id) ? { ok: true } : { ok: false, why: 'That answer isn\'t in Your answers.' };
    const [gone] = store.items.splice(i, 1);
    store.removed.push({ ...gone, removedAt: now });
    if (store.rule?.id === id) delete store.rule;
  } else if (op === 'restore') {
    const i = store.removed.findIndex(r => r.id === id);
    if (i < 0) return find(store, id) ? { ok: true } : { ok: false, why: 'There is nothing to bring back.' };
    const [back] = store.removed.splice(i, 1);
    delete back.removedAt;
    store.items.push(back);
  } else if (op === 'untidy') {
    const item = find(store, id);
    if (!item) return { ok: false, why: 'That answer isn\'t in Your answers.' };
    if (!item.tidied?.from?.length) return { ok: false, why: 'The tidy didn\'t change that one.' };
    for (const old of item.tidied.from) {
      const { removedAt, ...back } = old;
      store.items.push(back);
      if (!store.noMerge.includes(back.key)) store.noMerge.push(back.key);
    }
    if (!store.noMerge.includes(item.key)) store.noMerge.push(item.key);
    store.items.splice(store.items.indexOf(item), 1);
  } else return { ok: false, why: `${op} isn't a change to Your answers.` };
  save(store, root);
  return { ok: true };
}

// The weekly tidy's merges: [{ keep, from: [ids], value?, name? }]. One that touches a pair he undid is left.
function applyTidyUnlocked(merges, { root = ROOT, now = nowIso() } = {}) {
  const store = loadStore(root);
  let done = 0;
  for (const m of Array.isArray(merges) ? merges : []) {
    const keep = find(store, m.keep);
    const olds = (m.from || []).map(id => find(store, id)).filter(x => x && x.id !== keep?.id);
    if (!keep || !olds.length) continue;
    if ([keep, ...olds].some(i => store.noMerge.includes(i.key))) continue;
    const originalKeep = { ...keep };
    delete originalKeep.tidied;
    if (typeof m.value === 'string' && !keep.rule) keep.value = m.value;
    if (typeof m.name === 'string' && m.name.trim()) keep.name = m.name.trim();
    keep.tidied = { from: [...(keep.tidied?.from || [originalKeep]), ...olds.map(o => ({ ...o }))], until: new Date(Date.parse(now) + WEEK).toISOString() };
    store.items = store.items.filter(i => !olds.includes(i));
    done++;
  }
  store.tidyAt = now;
  save(store, root);
  return done;
}

export function tidyDue(root = ROOT, now = Date.now()) {
  const s = loadStore(root);
  return s.items.length > 1 && (!s.tidyAt || now - Date.parse(s.tidyAt) >= WEEK);
}

// Ids whose tidy week is running, with the question keys they stand for (the sheet's Tidied mark).
export function tidiedKeys(root = ROOT, now = Date.now()) {
  const keys = new Set();
  for (const i of loadStore(root).items) {
    if (!i.tidied?.from?.length || Date.parse(i.tidied.until) <= now) continue;
    keys.add(i.key);
    for (const o of i.tidied.from) keys.add(o.key);
  }
  return keys;
}

// The `answers` message.
export function answersMessage({ root = ROOT, id = null, now = new Date() } = {}) {
  const items = loadStore(root).items.map(i => {
    const live = i.tidied?.from?.length && Date.parse(i.tidied.until) > now.getTime();
    const out = { id: i.id, group: i.group, name: i.name, value: i.value ?? '', rule: !!i.rule };
    if (live) out.tidied = { from: i.tidied.from.map(o => (o.value ? `${o.name}: ${o.value}` : o.name)), until: i.tidied.until };
    return out;
  });
  return { type: 'answers', ...(id ? { id } : {}), at: now.toISOString(), items };
}

// Question text -> value: the answers (not the rules) as the learned kind.
export function learnedFromStore(root = ROOT) {
  const map = new Map();
  for (const i of loadStore(root).items) if (!i.rule && i.value !== '') map.set(i.key, i.value);
  return map;
}

// The rules as sentences, for a prompt.
export const rulesIn = (root = ROOT) => loadStore(root).items.filter(i => i.rule).map(i => i.name);

// The newest rule, while it may still apply to ready jobs.
export const newestRule = (root = ROOT) => loadStore(root).rule || null;

// A rule that allows a step ("Sign in with Google on Workday"): later jobs don't ask.
export function allowedByRule(words, root = ROOT) {
  const key = keyOf(words);
  return rulesIn(root).some(r => keyOf(r) === key);
}
