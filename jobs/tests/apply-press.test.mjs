// tests/apply-press.test.mjs — form.mjs fill … --press <id> end to end: the command run as an agent runs it, against
// a headless Chromium on a DevTools port and a local form. A refused answer presses nothing; a press moves a step
// and prints the next page with its ready next command; the submit control is never pressed. Needs Chromium.
import { pass, fail } from './helpers.mjs';
import assert from 'node:assert';
import { join } from 'path';
import { writeFileSync, rmSync, readFileSync } from 'fs';
import { execFile } from 'child_process';
import { createServer } from 'http';
import { chromium } from 'playwright';
import { makeRoot } from './fixtures/jobs-env.mjs';
import { controlFor, matchPage, fillValue, itemsFor } from '../lib/apply/replay.mjs';
import { startsApplication } from '../lib/apply/press.mjs';
import { sameQuestion } from '../lib/apply/kept.mjs';

const ok = (name, fn) => { try { fn(); pass(name); } catch (e) { fail(`${name} — ${e.message}`); } };
const okAsync = async (name, fn) => { try { await fn(); pass(name); } catch (e) { fail(`${name} — ${e.message}`); } };

const FORM = `<!doctype html><html><body><main>
<div aria-label="Application Progress"><ul><li><div>current step 2 of 3</div><div>My Experience</div></li></ul></div>
<form><label for="t">Phone type</label><select id="t" required><option value=""></option><option>Mobile</option><option>Home</option></select>
<button type="button" id="back">Back</button><button type="button" id="save">Save and Continue</button></form></main>
<script>
document.getElementById('save').onclick = () => { window.saved = (window.saved || 0) + 1; setTimeout(() => {
  document.querySelector('main').innerHTML = '<div aria-label="Application Progress"><ul><li><div>current step 3 of 3</div><div>Review</div></li></ul></div><h2>Review</h2><button type="button" id="sub">Submit</button>';
  document.getElementById('sub').onclick = () => { window.submitted = 1; };
}, 300); };
</script></body></html>`;

// replay: three pages in one document; each press keeps what the page held in window.got. With `wait`, each page loads
// that long behind a lone "Back to Job Posting", as a Workday step does.
const THREE = (extra, wait = 0) => `<!doctype html><html><body><main id="m"></main><script>
window.got = {};
const wait = ${wait};
const loading = (then) => { document.getElementById('m').innerHTML = '<button type="button">Back to Job Posting</button>'; setTimeout(then, wait); };
const pages = [
  '<ul><li aria-current="step">Step 1 of 3 My Information</li></ul><form><label for="n">First Name</label><input id="n" required><label for="t">Phone type</label><select id="t"><option value=""></option><option>Mobile</option><option>Home</option></select><button type="button" class="go">Save and Continue</button></form>',
  '<ul><li aria-current="step">Step 2 of 3 Questions</li></ul><form><label for="w">Why us</label><textarea id="w"></textarea><label><input type="checkbox" id="c" required> I agree to the terms</label>${extra}<button type="button" class="go">Next</button></form>',
  '<ul><li aria-current="step">Step 3 of 3 Review</li></ul><h2>Review</h2><button type="button" id="sub">Submit</button>',
];
let at = 0;
const show = () => {
  document.getElementById('m').innerHTML = pages[at];
  const go = document.querySelector('.go');
  if (go) go.onclick = () => { for (const el of document.querySelectorAll('input, select, textarea')) window.got[el.id] = el.type === 'checkbox' ? el.checked : el.value; at++; wait ? loading(show) : setTimeout(show, 200); };
  const sub = document.getElementById('sub'); if (sub) sub.onclick = () => { window.submitted = 1; };
};
wait ? loading(show) : show();
</script></body></html>`;
// press: a list that opens on a press (as Workday's prompts do), a box, and the submit control.
const PRESS = `<!doctype html><html><body><main><form>
<label id="sl">School</label><button type="button" id="school" aria-haspopup="listbox" aria-expanded="false" aria-labelledby="sl">Select One</button>
<div id="opts"></div>
<label><input type="checkbox" id="agree"> I agree to the terms</label>
<button type="button" id="sub">Submit</button></form></main>
<script>
document.getElementById('school').onclick = () => setTimeout(() => {
  document.getElementById('school').setAttribute('aria-expanded', 'true');
  document.getElementById('opts').innerHTML = '<ul role="listbox" id="lb"><li role="option">Elmridge University</li><li role="option">Kent State</li></ul>';
  for (const o of document.querySelectorAll('[role=option]')) o.onclick = () => { document.getElementById('school').textContent = o.textContent; document.getElementById('opts').innerHTML = ''; document.getElementById('school').setAttribute('aria-expanded', 'false'); };
}, 300);
document.getElementById('sub').onclick = () => { window.submitted = 1; };
</script></body></html>`;
const server = createServer((req, res) => {
  res.writeHead(200, { 'content-type': 'text/html' });
  if (req.url.startsWith('/press')) return res.end(PRESS);
  // A posting's own Apply opens the form; one under fields is a one-page form's submit.
  if (req.url.startsWith('/posting-form')) return res.end('<form><label for="e">Email</label><input id="e" required><button type="button" onclick="window.submitted = 1">Apply</button></form>');
  if (req.url.startsWith('/posting')) return res.end('<h1>Software Engineer</h1><p>New York</p><a class="btn" href="/sign-in">Apply Now</a>');
  if (req.url.startsWith('/sign-in')) return res.end('<form><label for="e">Email</label><input id="e"><label for="p">Password</label><input type="password" id="p"><button type="button">Sign In</button></form>');
  if (req.url.startsWith('/three-file')) return res.end(THREE('<label for="cv">Resume</label><input id="cv" type="file">'));
  res.end(req.url.startsWith('/three-new') ? THREE('<label for="x">Security clearance</label><input id="x" required>') : req.url.startsWith('/three-slow') ? THREE('', 1500) : req.url.startsWith('/three') ? THREE('') : FORM);
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const url = `http://127.0.0.1:${server.address().port}/apply`;
const port = 9400 + Math.floor(Math.random() * 90);
const browser = await chromium.launch({ headless: true, args: [`--remote-debugging-port=${port}`] });
const root = makeRoot();
const form = (...args) => new Promise((resolve) => execFile(process.execPath, ['scripts/apply/form.mjs', ...args], {
  env: { ...process.env, JOB_SEARCH_ROOT: root, APPLY_CDP_PORT: String(port), APPLY_CHROME_WINDOW: '1', MORROW_PIECE: '', MORROW_RUN: '' }, encoding: 'utf8', timeout: 60000,
}, (err, stdout, stderr) => resolve({ status: err ? err.code ?? 1 : 0, stdout, stderr })));

try {
  const page = await browser.newPage();
  await page.goto(url);
  writeFileSync(join(root, 'data', 'jobs', '7', 'run.json'), JSON.stringify({ key: '7', num: 7, events: [], pageUrl: url }));
  const read = await form('page', '7');
  const save = (read.stdout.match(/^Next: form\.mjs fill 7 '.*' --press (f\d+) {3}\("Save and Continue"\)$/m) || [])[1];
  await okAsync('fill --press: page ends with the ready next command', async () => {
    assert.equal(read.status, 0, read.stdout + read.stderr);
    assert.ok(save, read.stdout);
  });
  await okAsync('fill --press: an answer that did not take presses nothing (exit 2)', async () => {
    const r = await form('fill', '7', '[{"label":"Phone type","value":"Pager","source":"profile"}]', '--press', save);
    assert.equal(r.status, 2, r.stdout + r.stderr);
    assert.match(r.stdout, /Nothing pressed: 1 answer\(s\) did not take/);
    assert.equal(await page.evaluate(() => window.saved), undefined);
  });
  let sub;
  await okAsync('fill --press: every answer took, the step button pressed, the next step printed', async () => {
    const r = await form('fill', '7', '[{"label":"Phone type","value":"Mobile","source":"profile"}]', '--press', save);
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /1 of 1 set and recorded/);
    assert.match(r.stdout, new RegExp(`Pressed ${save} "Save and Continue"; the page now:`));
    assert.match(r.stdout, /^Step: Step 3 of 3 Review$/m);
    assert.equal(await page.evaluate(() => window.saved), 1);
    sub = (r.stdout.match(/^Buttons: (f\d+) "Submit"$/m) || [])[1];
    assert.ok(sub, r.stdout);
    assert.doesNotMatch(r.stdout, /^Next:/m, 'a Submit is no forward button');
  });
  await okAsync('fill \'[]\' --press: the submit control is refused (exit 2), nothing pressed', async () => {
    const r = await form('fill', '7', '[]', '--press', sub);
    assert.equal(r.status, 2, r.stdout + r.stderr);
    assert.match(r.stdout, /"Submit" is the form's submit control: --press never presses it \(a Prepare: form\.mjs finish 7; a Send: grant, then press it yourself\)/);
    assert.equal(await page.evaluate(() => window.submitted), undefined);
  });
  await okAsync('fill --press with no id is refused', async () => {
    const r = await form('fill', '7', '[]', '--press');
    assert.equal(r.status, 2); assert.match(r.stdout, /usage: form\.mjs fill 7/);
  });
  // replay, November 1: a Send whose tab was gone puts the recorded pages back in one call.
  const RECORD = [
    { url: 'x', press: 'Save and Continue', questions: [
      { label: 'First Name', kind: 'text', required: true, value: 'Ada', source: 'profile', options: [] },
      { label: 'Phone type', kind: 'select', required: false, value: 'Home', source: 'profile', options: ['Mobile', 'Home'] }] },
    { url: 'x', questions: [
      { label: 'Why us', kind: 'textarea', required: false, value: 'The work matters.', source: 'drafted', options: [] },
      { label: 'I agree to the terms', kind: 'checkbox', required: true, value: 'checked', source: 'consent', options: [] }] },
  ];
  const replayAt = async (path, pages = RECORD) => {
    const p = await browser.newPage();
    await p.goto(`http://127.0.0.1:${server.address().port}${path}`);
    for (const other of browser.contexts()[0].pages()) if (other !== p) await other.close();
    writeFileSync(join(root, 'data', 'jobs', '7', 'run.json'), JSON.stringify({ key: '7', num: 7, events: [], pageUrl: p.url(), agent: { at: '2026-11-01T10:00:00Z', pages } }));
    writeFileSync(join(root, 'data', 'jobs', '7', 'grant.json'), JSON.stringify({ at: '2026-11-01T11:00:00Z', answers: [['Phone type', 'Mobile'], ['I agree to the terms', 'consent']] }));
    return p;
  };
  await okAsync('replay: every recorded page put back, their sent answer first, each step pressed; it stops before the submit control', async () => {
    const p = await replayAt('/three');
    const r = await form('replay', '7');
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /- page 1: 2 of 2 answer\(s\) put back\n- pressed "Save and Continue"\n- page 2: 2 of 2 answer\(s\) put back\n- pressed "Next"/);
    assert.match(r.stdout, /Every recorded page is back/);
    assert.match(r.stdout, /^Step: Step 3 of 3 Review$/m);
    assert.deepEqual(await p.evaluate(() => [window.got, window.submitted]), [{ n: 'Ada', t: 'Mobile', w: 'The work matters.', c: true }, undefined]);
    const run = JSON.parse(readFileSync(join(root, 'data', 'jobs', '7', 'run.json'), 'utf8'));
    assert.ok(run.morrow.steps.some(x => x.words === 'Put the recorded answers back (2 pages)'));
  });
  await okAsync('replay: a last recorded page with no questions (the review) is no page left to put back (November 1)', async () => {
    await replayAt('/three', [...RECORD, { url: 'x', questions: [] }]);
    const r = await form('replay', '7');
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /Every recorded page is back/);
  });
  await okAsync('replay: the submit control after a page came back ends it, the recorded page the site skipped said (exit 0)', async () => {
    const skipped = { url: 'x', questions: [{ label: 'Security clearance level held', kind: 'text', required: true, value: 'None', source: 'profile', options: [] }] };
    const p = await replayAt('/three', [RECORD[0], skipped, RECORD[1]]);
    const r = await form('replay', '7');
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /- page 3: 2 of 2 answer\(s\) put back\n- pressed "Next"\n- page 2: not shown \(the site kept or skipped it\)\n#7: This page shows the submit control/);
    assert.equal(await p.evaluate(() => window.submitted), undefined);
  });
  await okAsync('replay: a page with a required field the record lacks stops there (exit 2), unpressed', async () => {
    const p = await replayAt('/three-new');
    const r = await form('replay', '7');
    assert.equal(r.status, 2, r.stdout + r.stderr);
    assert.match(r.stdout, /- page 2: 2 of 2 answer\(s\) put back\n! "Security clearance"\n#7: This page has a required field the record lacks/);
    assert.match(r.stdout, /^Step: Step 2 of 3 Questions$/m);
    assert.equal(await p.evaluate(() => window.got.w), undefined, 'page 2 was not pressed');
  });
  await okAsync('replay: a recorded file outside the job is refused, not uploaded (exit 2)', async () => {
    const page2 = { ...RECORD[1], questions: [...RECORD[1].questions, { label: 'Resume', kind: 'file', required: false, value: '/etc/hosts', source: 'profile', options: [] }] };
    const p = await replayAt('/three-file', [RECORD[0], page2]);
    const r = await form('replay', '7');
    assert.equal(r.status, 2, r.stdout + r.stderr);
    assert.match(r.stdout, /not one of the job's files: hosts/);
    assert.equal(await p.locator('#cv').inputValue(), '');
    await p.close();
  });
  await okAsync('replay: a page the record lacks says so (exit 2)', async () => {
    const p = await replayAt('/sign-in');
    const r = await form('replay', '7');
    assert.equal(r.status, 2); assert.match(r.stdout, /This page is none the record has/);
    await p.close();
  });
  await okAsync('page: a page still loading is read once its controls hold still (Workday at "0 controls", November 1)', async () => {
    await replayAt('/three-slow');
    const r = await form('page', '7');
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /: 2 controls, 1 required and empty/);
  });
  await okAsync('replay: each page read once it has loaded, every recorded page back', async () => {
    const p = await replayAt('/three-slow');
    const r = await form('replay', '7');
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /Every recorded page is back/);
    assert.deepEqual(await p.evaluate(() => window.got), { n: 'Ada', t: 'Mobile', w: 'The work matters.', c: true });
  });
  // press, November 1: any control page printed, pressed, and the page printed after it.
  await okAsync('press: a list pressed opens, and the page after it lists its options by id; an option pressed picks it', async () => {
    const p = await replayAt('/press');
    const read = await form('page', '7');
    assert.match(read.stdout, /^Press any of them by its id: form\.mjs press 7 <id>$/m);
    const school = JSON.parse(read.stdout.split('\n').find(l => l.includes('"School"'))).id;
    const r = await form('press', '7', school);
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, new RegExp(`^Pressed ${school} "Select One"; the page now:$`, 'm'));
    const kent = (r.stdout.match(/^Open list "School", 2 options: f\d+ "Elmridge University", (f\d+) "Kent State"$/m) || [])[1];
    assert.ok(kent, r.stdout);
    const r2 = await form('press', '7', kent);
    assert.equal(r2.status, 0, r2.stdout + r2.stderr);
    assert.doesNotMatch(r2.stdout, /Open list/);
    assert.equal(await p.evaluate(() => document.getElementById('school').textContent), 'Kent State');
  });
  await okAsync('press: a box pressed is ticked and said at once; the submit control is refused (exit 2), nothing pressed', async () => {
    const p = (await browser.contexts()[0].pages())[0];
    const read = await form('page', '7');
    const box = JSON.parse(read.stdout.split('\n').find(l => l.includes('"I agree to the terms"'))).id;
    const t0 = Date.now();
    const r = await form('press', '7', box);
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /"I agree to the terms".*"value":true/);
    assert.ok(Date.now() - t0 < 8000, `took ${Date.now() - t0} ms`);
    const sub = (read.stdout.match(/^Buttons: .*?(f\d+) "Submit"/m) || [])[1];
    const r2 = await form('press', '7', sub);
    assert.equal(r2.status, 2, r2.stdout + r2.stderr);
    assert.match(r2.stdout, /is the form's submit control/);
    assert.equal(await p.evaluate(() => window.submitted), undefined);
    const r3 = await form('press', '7');
    assert.equal(r3.status, 2); assert.match(r3.stdout, /usage: form\.mjs press 7 <id>/);
  });
  await okAsync('press: a posting\'s own Apply, on a page with no field, opens the form; under fields it is the submit (exit 2)', async () => {
    await replayAt('/posting');
    const read = await form('page', '7');
    const apply = (read.stdout.match(/(f\d+) "Apply Now"/) || [])[1];
    const r = await form('press', '7', apply);
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /\/sign-in: 1 control/);
    const p = await replayAt('/posting-form');
    const r2 = await form('press', '7', ((await form('page', '7')).stdout.match(/(f\d+) "Apply"/) || [])[1]);
    assert.equal(r2.status, 2, r2.stdout + r2.stderr);
    assert.match(r2.stdout, /is the form's submit control/);
    assert.equal(await p.evaluate(() => window.submitted), undefined);
  });
} finally {
  await browser.close();
  server.close();
  rmSync(root, { recursive: true, force: true });
}

ok('startsApplication: Apply on a page with no field, never on a site whose Apply sends the application (November 1)', () => {
  assert.equal(startsApplication('Apply Now', 0, 'https://careers.acme.com/en/sites/CX_1/job/1'), true);
  assert.equal(startsApplication('Apply', 0, 'https://careers.initech.com/careers/JobDetail/x/13355'), true);
  assert.equal(startsApplication('Apply', 0, 'https://ibegin.tcsapps.com/candidate/jobs/1'), false);
  assert.equal(startsApplication('Apply', 1, 'https://x.com/job'), false);
  assert.equal(startsApplication('Submit Application', 0, 'https://x.com/job'), false);
});

// --- replay's pure parts ---
const cs = [{ id: 'f1', label: 'Job Title', value: '' }, { id: 'f2', label: 'Job Title', value: 'Analyst' }, { id: 'f3', label: 'Phone', value: '' }, { id: 'f4', label: 'Agree', kind: 'checkbox', value: true }];
ok('controlFor: a twin by its number ("Job Title (2)"), else the first', () => {
  assert.equal(controlFor(cs, 'Job Title').id, 'f1'); assert.equal(controlFor(cs, 'Job Title (2)').id, 'f2'); assert.equal(controlFor(cs, 'Job Title (3)'), null);
});
ok('matchPage: the recorded page with most of its questions here, at least half, not one done', () => {
  const pages = [{ questions: [{ label: 'Email' }, { label: 'Phone' }, { label: 'City' }] }, { questions: [{ label: 'Job Title' }, { label: 'Job Title (2)' }] }];
  assert.equal(matchPage(pages, cs), 1);
  assert.equal(matchPage(pages, cs, new Set([1])), -1, 'one of three is under half');
});
ok('sameQuestion: a label under three words is inside nothing; a long one cut short still is (a "To" date, November 1)', () => {
  assert.equal(sameQuestion('To', 'Are you willing to relocate?'), false);
  assert.equal(sameQuestion('Type to Add Skills', 'To'), false);
  assert.equal(sameQuestion('Preferred First Name', 'First Name'), false);
  assert.equal(sameQuestion('Are you legally authorized to work in the United States?', 'Are you legally authorized to work'), true);
});
ok('controlFor, matchPage: under another label only a control of the recorded kind (yes/no lists into the "To" date)', () => {
  const near = (kind) => [{ id: 'f9', label: 'Are you legally authorized to work in the United States', kind, value: '' }];
  assert.equal(controlFor(near('date'), 'Are you legally authorized to work', 'select'), null);
  assert.equal(controlFor(near('combobox'), 'Are you legally authorized to work', 'select').id, 'f9');
  assert.equal(controlFor(near('date'), 'Are you legally authorized to work in the United States', 'select').id, 'f9', 'its own label is enough');
  const experience = [{ id: 'f1', label: 'From', kind: 'date', value: '' }, { id: 'f2', label: 'To', kind: 'date', value: '' }];
  const questions = { questions: [{ label: 'Are you willing to relocate?', kind: 'select' }, { label: 'Type to Add Skills', kind: 'select' }] };
  assert.equal(matchPage([questions], experience), -1);
});
ok('fillValue: their agreement ticks, a recorded box reads yes|no, empty is nothing', () => {
  assert.equal(fillValue({ kind: 'checkbox', value: 'checked' }), 'yes'); assert.equal(fillValue({ kind: 'checkbox', value: 'unchecked' }), 'no');
  assert.equal(fillValue({ kind: 'checkbox', value: null }, 'consent'), 'yes'); assert.equal(fillValue({ kind: 'text', value: '' }), null);
});
ok('itemsFor: their sent answer first; what the page holds is skipped; the site\'s own only into an empty box; a missing one said', () => {
  const page = { questions: [
    { label: 'Job Title (2)', kind: 'text', value: 'Analyst', source: 'profile' }, { label: 'Phone', kind: 'text', value: '555', source: 'form' },
    { label: 'Job Title', kind: 'text', value: 'Old', source: 'profile' }, { label: 'Agree', kind: 'checkbox', value: 'checked', source: 'consent' },
    { label: 'Salary', kind: 'text', value: '90k', source: 'learned' }] };
  const { items, missing } = itemsFor(page, cs, [['Job Title', 'Engineer']]);
  assert.deepEqual(items, [{ id: 'f3', label: 'Phone', value: '555' }, { id: 'f1', label: 'Job Title', value: 'Engineer' }]);
  assert.deepEqual(missing, ['Salary']);
});
ok('itemsFor: a file recorded by its shown name goes back as the job\'s file of that name (November 1)', () => {
  const files = ['/r/output/acme/Alex_Moreno_Resume.pdf', '/r/output/acme/Cover_Letter.pdf'];
  const page = { questions: [{ label: 'Resume/CV', kind: 'file', value: 'Alex_Moreno_Resume.pdf', source: 'profile' }, { label: 'Transcript', kind: 'file', value: 'Transcript.pdf', source: 'profile' }] };
  const here = [{ id: 'f5', label: 'Resume/CV', kind: 'file', value: '' }, { id: 'f6', label: 'Transcript', kind: 'file', value: '' }];
  assert.deepEqual(itemsFor(page, here, [], files).items, [{ id: 'f5', label: 'Resume/CV', value: files[0] }, { id: 'f6', label: 'Transcript', value: 'Transcript.pdf' }]);
  assert.deepEqual(itemsFor(page, [{ ...here[0], value: 'Alex_Moreno_Resume.pdf' }], [], files).items, [], 'the page holds it');
});
