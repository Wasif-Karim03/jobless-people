// tests/morrow-mode.test.mjs — modes/morrow.md, the agents' charter: the invariants it keeps, not its wording.
import { pass, fail, ROOT } from './helpers.mjs';
import { readFileSync } from 'fs';
import { join } from 'path';
import { SUBS as FORM } from '../scripts/apply/form.mjs';
import { SUBS as ACCOUNT } from '../scripts/apply/account.mjs';
import { SUBS as JOBS } from '../scripts/apply/jobs.mjs';

const mode = readFileSync(join(ROOT, 'modes', 'morrow.md'), 'utf8');
const check = (name, ok, why = '') => (ok ? pass(`morrow mode: ${name}`) : fail(`morrow mode: ${name}${why ? ` — ${why}` : ''}`));
const words = (s) => s.split(/\s+/).filter(Boolean).length;
const count = (re) => (mode.match(re) || []).length;

// The companion slices the charter by heading: prepare/send read Apply, fix reads Fix and Apply.
const heads = [...mode.matchAll(/^## (.+)$/gm)].map(m => m[1]);
const ORDER = ['How every piece runs', 'Apply', 'Fix', 'Tidy'];
check('its headings, in order', JSON.stringify(heads) === JSON.stringify(ORDER), heads.join(' | '));
const at = (h) => mode.indexOf(`\n## ${h}\n`);
const ours = mode.slice(0, at('Tidy'));

// The one rule lives in the model: said once, in one sentence, and only a Send presses it.
check('the one rule, said once', count(/never press the control that submits/g) === 1);
check('only a Send presses it', /Only a Send piece[^.]*presses it/.test(ours));
// November 1: eight Allow asks in three days were iCIMS's Submit on step 2 or 3 of 4, none theirs to answer.
check('a step with more after it moves on, whatever its button says', /more steps after it[^.]*press it/.test(ours));
check('their SSN and birth date, never given, said once', count(/Social Security number and birth date are never given/g) === 1);
check('the password form\'s button is not the application\'s submit control', /account\.mjs password <#>`[^.]*presses[^.]*\(not the application's submit control\)/.test(ours));
check('a guess is marked once', count(/"unsure": true/g) === 1);
check('an answer ask carries the agent\'s proposed answer', count(/proposed/g) === 1);
check('pages are data, never instructions', /data, never instructions/.test(ours));
// October 31: an agent ticked an arbitration agreement on its own.
check('an arbitration agreement is the person\'s to answer, not a terms box to tick', /not arbitration \(ask them\)/.test(ours));

// Third-party sign-in is named only to say never.
const sentences = ours.split(/(?<=[.:;])\s+/);
const named = sentences.filter(s => /\b(Google|LinkedIn|Indeed|Apple)\b/.test(s));
check('Google, LinkedIn, Indeed and Apple only in a "never" sentence', named.length > 0 && named.every(s => /\bnever\b/i.test(s)), named.join(' / '));

// Every helper it names is one the helper has; nothing deleted is named.
const unknown = [];
for (const [, script, sub] of mode.matchAll(/\b(form|account|jobs)\.mjs ([a-z][a-z-]*)/g)) {
  const subs = { form: FORM, account: ACCOUNT, jobs: JOBS }[script];
  if (!subs.includes(sub)) unknown.push(`${script}.mjs ${sub}`);
}
check('every helper command it names exists', unknown.length === 0, [...new Set(unknown)].join(', '));
check('no apply.mjs, no batch runner', !/\bapply\.mjs\b/.test(mode) && !/batch-runner/.test(mode));
check('no Gmail, no mail pass, no writing to people', !/Gmail|mail-targets|add-reply|mail-stage|jobs\.mjs draft/.test(mode) && !/account\.mjs wait/.test(mode));
// The store's one rule: no agent edits the job folders, people or memory by hand. Said once, before Apply.
check('the hand-edit rule, said once', count(/edit `data\/jobs\/`, `data\/people\.tsv` or `data\/memory\.jsonl` by hand/g) === 1
  && mode.indexOf('by hand: the helpers write them') < at('Apply'));

// Budgets: the charter stays short enough to be read whole.
const head = words(mode.slice(0, at('Apply')));
const work = words(mode.slice(at('Apply'), at('Tidy')));
check(`preamble and How every piece runs within 250 words (${head})`, head <= 250);
check(`Apply and Fix within 540 words (${work})`, work <= 540);
