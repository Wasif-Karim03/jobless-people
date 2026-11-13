// tests/apply-fill.test.mjs — the page scanner and the filler behind form.mjs page and fill (lib/apply/scan.mjs,
// lib/apply/fill.mjs): controls found with their labels, each kind set by its words and read back, the Workday
// dropdown taken by type-ahead (never an option click), no button pressed; then form.mjs page, fill and drop
// against a fixture root with no browser. Needs Playwright's Chromium.
import { pass, fail } from './helpers.mjs';
import assert from 'node:assert';
import { join } from 'path';
import { existsSync, mkdtempSync, mkdirSync, readdirSync, writeFileSync, readFileSync, realpathSync, rmSync, symlinkSync } from 'fs';
import { tmpdir } from 'os';
import { spawnSync } from 'child_process';
import { chromium } from 'playwright';
import { scanPage, readPage, frameTarget } from '../lib/apply/scan.mjs';
import { formFrame } from '../lib/apply/sites.mjs';
import { fillPage, findControl, isoDate, recordKind, holds, pickOption } from '../lib/apply/fill.mjs';
import { pageLines, nextLines, recordedQuestions, nearOptions, SUBS } from '../scripts/apply/form.mjs';
import { pressStep, forwardButton, submitByWords, moreSteps } from '../lib/apply/press.mjs';
import { makeRoot, prepared, Q } from './fixtures/jobs-env.mjs';
import { confinedUpload, uploadFile, uploadsDir } from '../lib/apply/upload.mjs';

const ok = (name, fn) => { try { fn(); pass(name); } catch (e) { fail(`${name} — ${e.message}`); } };
const okAsync = async (name, fn) => { try { await fn(); pass(name); } catch (e) { fail(`${name} — ${e.message}`); } };
const form = (root, ...args) => spawnSync(process.execPath, ['scripts/apply/form.mjs', ...args], {
  env: { ...process.env, JOB_SEARCH_ROOT: root, APPLY_CDP_PORT: '1', MORROW_PIECE: '', MORROW_RUN: '' }, encoding: 'utf8', timeout: 20000,
});
const byLabel = (controls, label) => controls.find(c => c.label === label);

// --- pure ---

// The job's own files, at their real paths, under the root every fill reads (JOB_SEARCH_ROOT).
const JOB7 = join(process.env.JOB_SEARCH_ROOT, 'data', 'jobs', '7');
mkdirSync(JOB7, { recursive: true });

{
  const root = mkdtempSync(join(tmpdir(), 'apply-confined-'));
  process.env.JOB_SEARCH_UPLOADS = join(root, 'uploads');
  const job = join(root, 'data', 'jobs', '7');
  mkdirSync(job, { recursive: true });
  mkdirSync(join(uploadsDir(), '7'), { recursive: true });
  writeFileSync(join(job, 'resume.pdf'), '%PDF-1.4 fixture');
  writeFileSync(join(uploadsDir(), '7', 'x.pdf'), '%PDF-1.4 fixture');
  symlinkSync('/etc/hosts', join(job, 'link.pdf'));
  ok('confinedUpload: the job\'s own file and its upload copy, at their real paths', () => {
    assert.equal(confinedUpload(join(job, 'resume.pdf'), { root }), realpathSync(join(job, 'resume.pdf')));
    assert.equal(confinedUpload(join(uploadsDir(), '7', 'x.pdf'), { root }), realpathSync(join(uploadsDir(), '7', 'x.pdf')));
  });
  ok('confinedUpload: a file outside the jobs, a climb out, a symlink out and a missing file are refused', () => {
    assert.equal(confinedUpload('/etc/hosts', { root }), null);
    assert.equal(confinedUpload(join(root, 'data/jobs/7/../../../../etc/hosts'), { root }), null);
    assert.equal(confinedUpload(join(job, 'link.pdf'), { root }), null);
    assert.equal(confinedUpload(join(job, 'missing.pdf'), { root }), null);
  });
  // A path shaped like a job's resume, outside the jobs, that links to any file: never copied.
  const evil = join(root, 'x', 'jobs', '7');
  mkdirSync(evil, { recursive: true });
  writeFileSync(join(root, 'outside.txt'), 'SECRET');
  symlinkSync(join(root, 'outside.txt'), join(evil, 'resume.pdf'));
  rmSync(uploadsDir(), { recursive: true, force: true });
  ok('uploadFile: a source outside the jobs (a symlink at <tmp>/x/jobs/7/resume.pdf) is refused and nothing is copied', () => {
    assert.equal(uploadFile({ num: 7, resume: join(evil, 'resume.pdf') }, 'resume', root), null);
    assert.ok(!existsSync(uploadsDir()) || readdirSync(uploadsDir(), { recursive: true }).length === 0);
  });
  ok('uploadFile: the job\'s own resume is copied under the person\'s name', () => {
    const dest = uploadFile({ num: 7, resume: 'data/jobs/7/resume.pdf' }, 'resume', root);
    assert.equal(readFileSync(dest, 'utf8'), '%PDF-1.4 fixture');
  });
  delete process.env.JOB_SEARCH_UPLOADS;
}

ok('recordKind: the record keeps seven kinds', () => {
  assert.equal(recordKind('email'), 'text'); assert.equal(recordKind('combobox'), 'select'); assert.equal(recordKind('checkboxes'), 'checkbox');
  assert.equal(recordKind('buttons'), 'radio'); assert.equal(recordKind('textarea'), 'textarea'); assert.equal(recordKind('file'), 'file');
});
ok('isoDate: as given, MM/DD/YYYY and MM/YYYY (first of the month); else null', () => {
  assert.equal(isoDate('2026-06-01'), '2026-06-01'); assert.equal(isoDate('6/15/2026'), '2026-06-15'); assert.equal(isoDate('06/2026'), '2026-06-01'); assert.equal(isoDate('June 2026'), null);
});
ok('findControl: by id, exact label, normalized label, then the one label it begins', () => {
  const cs = [{ id: 'a1', label: 'First Name' }, { id: 'a2', label: 'Phone number *' }, { id: 'a3', label: 'LinkedIn Profile' }, { id: 'a4', label: 'Website' }];
  assert.equal(findControl(cs, { id: 'a3' }).label, 'LinkedIn Profile');
  assert.equal(findControl(cs, { label: 'First Name' }).id, 'a1');
  assert.equal(findControl(cs, { label: 'phone number' }).id, 'a2');
  assert.equal(findControl(cs, { label: 'LinkedIn' }).id, 'a3');
  assert.equal(findControl(cs, { label: 'Middle Name' }), null);
});
ok('holds: a phone by its digits, a date by its digits, a file by its name, a box by its state, a choice by its words', () => {
  assert.ok(holds({ value: '(555) 010-2020' }, '555-010-2020', { kind: 'tel' }));
  assert.ok(holds({ value: '06/2026' }, '06/2026', { kind: 'date' }));
  assert.ok(holds({ value: '6/2026' }, '06/2026', { kind: 'date' }), 'Workday shows the month without its zero');
  assert.ok(holds({ value: '6/15/2026' }, '2026-06-15', { kind: 'date' }));
  assert.ok(!holds({ value: '6/2026' }, '07/2026', { kind: 'date' }));
  assert.ok(holds({ value: 'C:\\fakepath\\Resume.pdf' }, 'output/eta/Resume.pdf', { kind: 'file' }));
  assert.ok(holds({ value: true }, 'yes', { kind: 'checkbox' })); assert.ok(!holds({ value: true }, 'no', { kind: 'checkbox' }));
  assert.ok(holds({ value: 'Yes, I am authorized' }, 'yes', { kind: 'radio', picked: 'Yes, I am authorized' }));
  assert.ok(!holds({ value: '' }, 'Ada', { kind: 'text' }));
});
ok('holds: a choice is the picked option\'s whole words, not a part of another; ticked boxes are the same set', () => {
  assert.ok(!holds({ value: 'Female' }, 'Male', { kind: 'select', picked: 'Male' }));
  assert.ok(!holds({ value: 'Not Hispanic or Latino' }, 'Hispanic or Latino', { kind: 'combobox', picked: 'Hispanic or Latino' }));
  assert.ok(!holds({ value: 'None of the above' }, 'No', { kind: 'radio', picked: 'No' }));
  assert.ok(!holds({ value: 'South Asian' }, 'Asian', { kind: 'radio', picked: 'Asian' }));
  assert.ok(holds({ value: 'Ontario required' }, 'ON', { kind: 'combobox', picked: 'Ontario' }), 'Workday appends required to a shown value');
  assert.ok(holds({ value: 'Monday; Tuesday' }, 'Tuesday; Monday', { kind: 'checkboxes' }));
  assert.ok(!holds({ value: 'Monday; Tuesday; Friday' }, 'Monday; Tuesday', { kind: 'checkboxes' }), 'a stray tick is not held');
});
ok('nearOptions: the options sharing a word with the answer come first, then the list\'s head', () => {
  const opts = ['Accounting', 'Actuarial Science', 'Biology', 'Computer and Information Science', 'Computer Engineering', 'Data Analytics', 'Zoology'];
  assert.deepEqual(nearOptions(opts, 'Computer Science', 4), ['Computer and Information Science', 'Actuarial Science', 'Computer Engineering', 'Accounting'], 'two shared words first, then one shared word in the list\'s order');
  assert.deepEqual(nearOptions(opts, 'ON', 3), ['Accounting', 'Actuarial Science', 'Biology'], 'a short answer has no word to share');
});
ok('pickOption: the exact words first, a yes or no by its meaning, then the option the words begin', () => {
  assert.equal(pickOption(['Alberta', 'Ontario', 'Yukon'], 'ON'), 1, 'ON is Ontario, not a yes');
  assert.equal(pickOption(['Yes', 'No', 'None'], 'None'), 2);
  assert.equal(pickOption(['I am not authorized', 'I am authorized'], 'No'), 0);
  assert.equal(pickOption(['Yes, I am', 'No'], 'yes'), 0);
  assert.equal(pickOption(['Select one', 'Full-time', 'Part-time'], 'Full-time'), 1);
  assert.equal(pickOption(['Red', 'Green'], 'Blue'), -1);
});
ok('pickOption: of the options that hold the words, the nearest; a short option begins the words only at a word\'s end (October 31)', () => {
  const vet = ['I identify as one or more of the classifications of protected veteran', 'I identify as a veteran, just not a protected veteran', 'I am not a protected veteran', 'I do not wish to self-identify'];
  assert.equal(pickOption(vet, 'not a protected veteran'), 2);
  assert.equal(pickOption(['No', 'I am not a protected veteran'], 'not a protected veteran'), 1, 'No does not begin "not"');
  const ally = ['I identify as one or more of the classifications of protected veteran', 'I identify as a veteran, just not a protected veteran', 'I am not a veteran', 'I do not wish to self-identify'];
  assert.equal(pickOption(ally, 'not a protected veteran'), -1, 'no option claims it: the agent picks from the list');
  assert.equal(pickOption(ally, 'I am not a veteran'), 2);
  assert.equal(pickOption(['Not Hispanic or Latino', 'Hispanic or Latino'], 'Hispanic'), 1);
  assert.equal(pickOption(["Bachelor's", "Bachelor's Degree", 'Master'], "Bachelor's Degree in Computer Science"), 1);
});

ok('recordedQuestions: the agent\'s rows keep their source and mark; the site\'s filled rows are form; a failed row, an empty one, an unticked box and a known label are not', () => {
  const results = [
    { ok: true, item: { label: 'First Name', value: 'Ada', source: 'profile' }, control: { id: 'a', label: 'First Name', kind: 'text', required: true }, now: 'Ada' },
    { ok: true, item: { label: 'GPA', value: '3.8', source: 'drafted', unsure: true }, control: { id: 'b', label: 'GPA', kind: 'text' }, now: '3.8' },
    { ok: false, item: { label: 'Summary', value: 'x' }, control: { id: 'c', label: 'Summary', kind: 'textarea' }, now: '' },
    { ok: true, item: { label: 'Agree', value: 'yes', source: 'consent' }, control: { id: 'd', label: 'Agree', kind: 'checkbox', required: true }, now: true },
  ];
  const after = [
    { id: 'a', label: 'First Name', kind: 'text', value: 'Ada' }, { id: 'b', label: 'GPA', kind: 'text', value: '3.8' }, { id: 'c', label: 'Summary', kind: 'textarea', value: 'stale' },
    { id: 'd', label: 'Agree', kind: 'checkbox', value: true }, { id: 'e', label: 'Last Name', kind: 'text', value: 'Lovelace' }, { id: 'f', label: 'Phone', kind: 'tel', value: '' },
    { id: 'g', label: 'Newsletter', kind: 'checkbox', value: false }, { id: 'h', label: 'Country', kind: 'combobox', value: 'Canada', options: ['Canada', 'Mexico'] },
  ];
  const { own, rest } = recordedQuestions(results, after, new Set(['Country']));
  assert.deepEqual(own.map(q => [q.label, q.value, q.source, q.unsure]), [['First Name', 'Ada', 'profile', false], ['GPA', '3.8', 'drafted', true], ['Agree', 'checked', 'consent', false]]);
  assert.deepEqual(rest.map(q => [q.label, q.value, q.source, q.kind]), [['Last Name', 'Lovelace', 'form', 'text']]);
  const twins = [...after, { id: 'a2', label: 'First Name', kind: 'text', value: 'Ada' }, { id: 'e2', label: 'Last Name', kind: 'text', value: 'Lovelace' }];
  assert.deepEqual(recordedQuestions(results, twins, new Set(['Country'])).rest.map(q => q.label), ['Last Name'], 'a hidden twin of a set or a seen label is the same question');
});

// --- a page ---

const PAGE = `<!doctype html><html><body>
<form id="f">
  <label for="fn">First Name *</label><input id="fn" required>
  <label for="em">Email</label><input id="em" type="email">
  <label for="ph">Phone</label><input id="ph" type="tel">
  <label for="sum">Summary</label><textarea id="sum" maxlength="20"></textarea>
  <label for="src">How did you hear about us?</label>
  <select id="src"><option value="">Select…</option><option>LinkedIn</option><option>Company website</option><option>A friend</option></select>
  <label for="yrs">Years of experience</label>
  <select id="yrs" role="combobox" aria-haspopup="listbox"><option value="">— Make a Selection —</option><option>0-2</option><option>3-5</option><option>6+</option></select>
  <fieldset><legend>Are you authorized to work in Canada? *</legend>
    <label><input type="radio" name="auth" value="y"> Yes</label><label><input type="radio" name="auth" value="n"> No</label></fieldset>
  <fieldset><legend>Days</legend>
    <label><input type="checkbox" name="d" value="mon"> Monday</label><label><input type="checkbox" name="d" value="tue"> Tuesday</label><label><input type="checkbox" name="d" value="wed"> Wednesday</label></fieldset>
  <label><input type="checkbox" id="agree"> I agree to the terms</label>
  <label for="city">City</label>
  <input id="city" role="combobox" aria-controls="city-list" aria-expanded="false" autocomplete="off">
  <ul id="city-list" role="listbox" hidden></ul>
  <label for="start">Start date</label><input id="start" type="date">
  <div data-automation-id="formField-available"><label for="av-m">Available from</label>
    <input id="av-m" data-automation-id="dateSectionMonth-input" aria-label="Month" size="2">/<input id="av-d" data-automation-id="dateSectionDay-input" aria-label="Day" size="2">/<input id="av-y" data-automation-id="dateSectionYear-input" aria-label="Year" size="4"></div>
  <div data-automation-id="formField-country"><label id="co-l">Country</label>
    <button type="button" id="co" aria-haspopup="listbox" aria-labelledby="co-l" aria-expanded="false">select one</button>
    <ul id="co-list" role="listbox" hidden><li role="option">Canada</li><li role="option">United States</li><li role="option">Mexico</li></ul></div>
  <label for="ln">Last Name</label><input id="ln" value="Lovelace">
  <div class="field"><label id="dep-l">Department</label>
    <button type="button" id="dep" aria-haspopup="listbox" aria-labelledby="dep-l" aria-expanded="false">Choose</button>
    <ul id="dep-list" role="listbox" hidden><li role="option">Sales</li><li role="option">Engineering</li><li role="option">Design</li></ul></div>
  <div data-automation-id="formField-cv"><label id="cv-l">Resume/CV</label>
    <div data-automation-id="file-upload-drop-zone" aria-labelledby="cv-l">Upload a file (5MB max). PDF, DOC, DOCX or TXT file types.<input id="cv" type="file" style="display:none"><div aria-live="assertive">Alex_Moreno_Resume.pdf successfully uploaded</div></div></div>
  <p>Military status</p>
  <div><label><input type="checkbox" name="mil" value="a"> I am currently serving</label><label><input type="checkbox" name="mil" value="b"> I am a spouse of a veteran</label></div>
  <div><label><input type="checkbox" id="grad"> Graduated</label><div role="alert">Graduated</div></div>
  <label for="res">Resume</label><input id="res" type="file">
  <label for="zip">Postal code</label><input id="zip" aria-invalid="true" aria-describedby="zip-err"><div id="zip-err" role="alert">Not a valid postal code</div>
  <label for="pw">Password</label><input id="pw" type="password">
  <button type="button" id="next">Next</button>
  <button type="submit" id="go">Submit Application</button>
</form>
<script>
  const cities = ['Toronto', 'Vancouver', 'Montreal', 'Calgary'];
  const city = document.getElementById('city'), list = document.getElementById('city-list');
  const draw = (q) => { list.innerHTML = ''; list.hidden = false; city.setAttribute('aria-expanded', 'true');
    for (const c of cities.filter(c => c.toLowerCase().includes(q.toLowerCase()))) { const li = document.createElement('li'); li.setAttribute('role', 'option'); li.textContent = c;
      li.onclick = () => { city.value = c; list.hidden = true; }; list.appendChild(li); } };
  city.addEventListener('focus', () => draw(city.value)); city.addEventListener('input', () => draw(city.value));
  city.addEventListener('keydown', (e) => { if (e.key === 'Enter' && list.firstChild) { city.value = list.firstChild.textContent; list.hidden = true; e.preventDefault(); } if (e.key === 'Escape') list.hidden = true; });
  // The Workday-like list: type-ahead, Enter picks; clicking an option crashes (as Workday did, July).
  const co = document.getElementById('co'), coList = document.getElementById('co-list'); let typed = '', t;
  co.addEventListener('click', () => { coList.hidden = false; co.setAttribute('aria-expanded', 'true'); typed = ''; });
  document.addEventListener('keydown', (e) => { if (coList.hidden) return; if (e.key.length === 1) { typed += e.key; clearTimeout(t); t = setTimeout(() => typed = '', 1200); }
    if (e.key === 'Enter') { const m = [...coList.children].find(li => li.textContent.toLowerCase().startsWith(typed.toLowerCase())); if (m) { co.textContent = m.textContent; co.dataset.value = m.textContent; } coList.hidden = true; } });
  for (const li of coList.children) li.onclick = () => { window.crashed = 1; document.body.innerHTML = 'Error'; };
  // A plain list button (Ashby, Lever): no type-ahead; Enter takes the first option; a click takes that one.
  const dep = document.getElementById('dep'), depList = document.getElementById('dep-list');
  dep.addEventListener('click', () => { depList.hidden = !depList.hidden; dep.setAttribute('aria-expanded', String(!depList.hidden)); });
  document.addEventListener('keydown', (e) => { if (!depList.hidden && e.key === 'Enter') { dep.textContent = depList.children[0].textContent; depList.hidden = true; } });
  for (const li of depList.children) li.onclick = () => { dep.textContent = li.textContent; depList.hidden = true; };
  // Workday-like date boxes: digits typed into the month walk on.
  const m = document.getElementById('av-m'), d = document.getElementById('av-d'), y = document.getElementById('av-y');
  m.addEventListener('input', () => { if (m.value.length >= 2) { const rest = m.value.slice(2); m.value = m.value.slice(0, 2); d.focus(); if (rest) { d.value = rest; d.dispatchEvent(new Event('input')); } } });
  d.addEventListener('input', () => { if (d.value.length >= 2) { const rest = d.value.slice(2); d.value = d.value.slice(0, 2); y.focus(); if (rest) y.value = rest; } });
  document.getElementById('go').addEventListener('click', (e) => { e.preventDefault(); window.pressed = 1; });
  document.getElementById('next').addEventListener('click', () => { window.pressed = 1; });
</script></body></html>`;

const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage();
  await page.setContent(PAGE);
  const controls = await scanPage(page);
  const labels = controls.map(c => c.label);

  ok('scan: every question is a control with its label and kind; the password box and the buttons are not', () => {
    for (const l of ['First Name', 'Email', 'Phone', 'Summary', 'How did you hear about us?', 'Are you authorized to work in Canada?', 'Days', 'I agree to the terms', 'City', 'Start date', 'Available from', 'Country', 'Last Name', 'Department', 'Resume/CV', 'Military status', 'Graduated', 'Resume', 'Postal code']) {
      assert.ok(labels.some(x => x.replace(/\s*\*$/, '') === l), `has "${l}" in ${JSON.stringify(labels)}`);
    }
    assert.ok(!labels.some(l => /password/i.test(l)), 'no password');
    assert.ok(!controls.some(c => /submit|next/i.test(c.label || '') && c.kind !== 'buttons'), 'no Next or Submit');
    const kinds = Object.fromEntries(controls.map(c => [c.label.replace(/\s*\*$/, ''), c.kind]));
    assert.equal(kinds['Email'], 'email'); assert.equal(kinds['Summary'], 'textarea'); assert.equal(kinds['How did you hear about us?'], 'select');
    assert.equal(kinds['Are you authorized to work in Canada?'], 'radio'); assert.equal(kinds['Days'], 'checkboxes'); assert.equal(kinds['I agree to the terms'], 'checkbox');
    assert.equal(kinds['City'], 'combobox'); assert.equal(kinds['Country'], 'combobox'); assert.equal(kinds['Resume'], 'file'); assert.equal(kinds['Available from'], 'date'); assert.equal(kinds['Start date'], 'date');
    assert.equal(kinds['Department'], 'combobox');
    assert.ok(controls.find(c => c.label === 'Country').workday, 'a list in a Workday field box is Workday\'s');
    assert.ok(!controls.find(c => c.label === 'Department').workday, 'a plain list is not');
    assert.equal(controls.find(c => c.label === 'Last Name').value, 'Lovelace');
  });
  ok('scan: what the real pages showed: the uploaded file by its name, not the blurb; a success line is no error; a legend-less group takes the question above it; a live region repeating the label is no error', () => {
    const cv = controls.find(c => c.label === 'Resume/CV');
    assert.equal(cv.kind, 'file'); assert.equal(cv.value, 'Alex_Moreno_Resume.pdf'); assert.equal(cv.error, undefined);
    const mil = controls.find(c => c.label === 'Military status');
    assert.equal(mil.kind, 'checkboxes'); assert.deepEqual(mil.options, ['I am currently serving', 'I am a spouse of a veteran']);
    assert.equal(controls.find(c => c.label === 'Graduated').error, undefined);
    assert.equal(controls.find(c => c.label === 'Available from').parts, 3);
  });
  ok('scan: required is read from the mark and the attribute; a select lists its options without the placeholder; the site\'s error comes along', () => {
    assert.ok(controls.find(c => /^First Name/.test(c.label)).required);
    assert.ok(controls.find(c => /^Are you authorized/.test(c.label)).required);
    assert.ok(!controls.find(c => c.label === 'Resume').required, 'a bare file input with no mark of its own is not required by another field\'s mark');
    assert.equal(controls.find(c => c.label === 'Resume').value, '', 'and takes no other upload\'s name');
    assert.ok(!controls.find(c => /^Email/.test(c.label)).required);
    assert.deepEqual(controls.find(c => /^How did you hear/.test(c.label)).options, ['LinkedIn', 'Company website', 'A friend']);
    assert.deepEqual(controls.find(c => /^Days/.test(c.label)).options, ['Monday', 'Tuesday', 'Wednesday']);
    assert.match(controls.find(c => /^Postal code/.test(c.label)).error || '', /not a valid postal code/i);
  });
  ok('pageLines: a header with the required-and-empty names, one JSON line per control, how to press by id; the fill hint only in begin', () => {
    const lines = pageLines(7, 'https://x/apply', controls);
    assert.match(lines[0], /^#7 page https:\/\/x\/apply: \d+ controls, 2 required and empty \("First Name", "Are you authorized to work in Canada\?"\)/);
    assert.equal(lines.length, controls.length + 2);
    const c = JSON.parse(lines[1]);
    assert.ok(c.id && c.label && c.kind);
    assert.ok(!lines.some(l => /form\.mjs fill 7/.test(l)));
    assert.equal(lines.at(-1), 'Press any of them by its id: form.mjs press 7 <id>');
  });
  ok('pageLines: a value over 120 chars prints as its start, "…" and its length', () => {
    const letter = 'Dear team, '.repeat(40);
    const [, line] = pageLines(7, 'https://x', [{ id: 'a1', label: 'Cover letter', kind: 'textarea', value: letter }, { id: 'a2', label: 'Name', kind: 'text', value: 'Alex' }]);
    assert.equal(JSON.parse(line).value, `${letter.slice(0, 120)}… (${letter.length} chars)`);
    assert.equal(JSON.parse(pageLines(7, 'https://x', [{ id: 'a2', label: 'Name', kind: 'text', value: 'Alex' }])[1]).value, 'Alex');
  });

  const resume = join(JOB7, 'Resume.pdf');
  writeFileSync(resume, '%PDF-1.4 fixture');
  const items = [
    { label: 'First Name', value: 'Ada', source: 'profile' },
    { label: 'Email', value: 'ada@example.com', source: 'profile' },
    { label: 'Phone', value: '555-010-2020', source: 'profile' },
    { label: 'Summary', value: 'Too long for a twenty character box by far', source: 'drafted' },
    { label: 'How did you hear about us?', value: 'company website', source: 'profile' },
    { label: 'Years of experience', value: '0-2', source: 'profile' },
    { label: 'Are you authorized to work in Canada?', value: 'Yes', source: 'profile' },
    { label: 'Days', value: 'Monday; Wednesday', source: 'learned' },
    { label: 'I agree to the terms', value: 'yes', source: 'consent' },
    { label: 'City', value: 'Montreal', source: 'profile' },
    { label: 'Start date', value: '06/15/2026', source: 'profile' },
    { label: 'Available from', value: '06/15/2026', source: 'profile' },
    { label: 'Country', value: 'Canada', source: 'profile' },
    { label: 'Department', value: 'Engineering', source: 'profile' },
    { label: 'Resume', value: resume, source: 'profile' },
    { label: 'Postal code', value: 'M5V 2T6', source: 'profile' },
    { label: 'Middle Name', value: 'X', source: 'profile' },
    { label: 'Submit Application', value: 'yes', source: 'profile' },
  ];
  const { results, after, open } = await fillPage(page, items);
  const got = Object.fromEntries(results.map(r => [r.item.label, r]));

  ok('fill: text, email and phone are typed and read back', () => {
    for (const l of ['First Name', 'Email', 'Phone']) assert.ok(got[l].ok, `${l}: ${got[l].why}`);
    assert.equal(got['Phone'].now, '555-010-2020');
  });
  ok('fill: a box with a maximum refuses a longer answer and says so', () => { assert.ok(!got['Summary'].ok); assert.match(got['Summary'].why, /20 characters/); });
  ok('fill: a native select is picked by its words, case aside', () => { assert.ok(got['How did you hear about us?'].ok); assert.equal(got['How did you hear about us?'].now, 'Company website'); });
  ok('scan and fill: a native select marked combobox (iCIMS) is still a list: its options apart, picked by its words', () => {
    const yrs = controls.find(c => c.label === 'Years of experience');
    assert.equal(yrs.kind, 'select'); assert.deepEqual(yrs.options, ['0-2', '3-5', '6+']); assert.equal(yrs.value, '');
    assert.ok(got['Years of experience'].ok, got['Years of experience'].why); assert.equal(got['Years of experience'].now, '0-2');
  });
  ok('fill: a radio is clicked through its label and the page holds it', () => { assert.ok(got['Are you authorized to work in Canada?'].ok, got['Are you authorized to work in Canada?'].why); assert.match(got['Are you authorized to work in Canada?'].now, /Yes/); });
  ok('fill: a checkbox group takes a ;-list; a single box is ticked', () => {
    assert.ok(got['Days'].ok, got['Days'].why); assert.match(got['Days'].now, /Monday/); assert.match(got['Days'].now, /Wednesday/); assert.doesNotMatch(got['Days'].now, /Tuesday/);
    assert.ok(got['I agree to the terms'].ok); assert.equal(got['I agree to the terms'].now, true);
  });
  ok('fill: a typed combobox gets the words and the match', () => { assert.ok(got['City'].ok, got['City'].why); assert.equal(got['City'].now, 'Montreal'); });
  ok('fill: a native date box takes MM/DD/YYYY', () => { assert.ok(got['Start date'].ok, got['Start date'].why); assert.equal(got['Start date'].now, '2026-06-15'); });
  ok('fill: the Workday date walks the digits across its three boxes', () => { assert.ok(got['Available from'].ok, got['Available from'].why); assert.equal(String(got['Available from'].now).replace(/\D/g, ''), '06152026'); });
  await okAsync('fill: a Workday date given as YYYY-MM-DD goes in as month, day, year, over the one held', async () => {
    const r = await fillPage(page, [{ label: 'Available from', value: '2026-07-04' }]);
    assert.ok(r.results[0].ok, r.results[0].why); assert.equal(String(r.results[0].now).replace(/\D/g, ''), '07042026');
  });
  ok('fill: the Workday list is taken by type-ahead and Enter; no option is clicked', async () => {
    assert.ok(got['Country'].ok, got['Country'].why); assert.equal(got['Country'].now, 'Canada');
    assert.equal(await page.evaluate(() => window.crashed), undefined);
  });
  ok('fill: a plain list button gets its option clicked (Enter would have taken the first)', () => { assert.ok(got['Department'].ok, got['Department'].why); assert.equal(got['Department'].now, 'Engineering'); });
  ok('recordedQuestions on the page: the agent\'s rows as its own, the site\'s filled Last Name as form, the failed Summary as neither', () => {
    const { own, rest } = recordedQuestions(results, after);
    assert.ok(own.some(q => q.label === 'First Name' && q.value === 'Ada' && q.source === 'profile'));
    assert.ok(own.some(q => q.label === 'I agree to the terms' && q.value === 'checked' && q.source === 'consent'));
    assert.ok(!own.some(q => q.label === 'Summary'));
    assert.deepEqual(rest.map(q => [q.label, q.value, q.source]), [['Last Name', 'Lovelace', 'form'], ['Resume/CV', 'Alex_Moreno_Resume.pdf', 'form']]);
    assert.deepEqual(recordedQuestions(results, after, new Set(['Last Name', 'Resume/CV'])).rest, [], 'a row the record knows is not recorded again as the site\'s');
  });
  ok('fill: a file goes in by its path', () => { assert.ok(got['Resume'].ok, got['Resume'].why); assert.match(String(got['Resume'].now), /Resume\.pdf/); });
  ok('fill: the site\'s error on a field comes back with the result', () => { assert.ok(got['Postal code'].ok); assert.match(got['Postal code'].error || '', /postal code/i); });
  ok('fill: a label no control has is said, with the page\'s labels', () => { assert.ok(!got['Middle Name'].ok); assert.match(got['Middle Name'].why, /no such control/); assert.ok(got['Middle Name'].near.length > 5); });
  ok('fill: the submit control is no control; nothing was pressed', async () => {
    assert.ok(!got['Submit Application'].ok);
    assert.equal(await page.evaluate(() => window.pressed), undefined);
  });
  ok('fill: open lists the required controls still empty (the summary was refused), nothing else', () => {
    assert.deepEqual(open.map(c => c.label.replace(/\s*\*$/, '')), []);
    assert.ok(after.length >= 14);
  });
  await okAsync('fill: a dropdown with no match says so and lists what it showed', async () => {
    const r = await fillPage(page, [{ label: 'Country', value: 'Narnia' }]);
    assert.ok(!r.results[0].ok); assert.match(r.results[0].why, /no such option/); assert.deepEqual(r.results[0].options, ['Canada', 'United States', 'Mexico']);
    assert.equal(await page.evaluate(() => window.crashed), undefined);
  });
  rmSync(join(resume, '..'), { recursive: true, force: true });
  // Workday's ways, October 30: a Company box redrawn once left (a new element, so a new id), a date box under a
  // transparent layer (a click waits out its timeout; a focus does not), an upload whose file name sits two
  // levels above its input, outside any field box.
  const page2 = await browser.newPage();
  await page2.setContent(`<!doctype html><html><body><form>
<div data-automation-id="formField-c1"><label for="c1">Company</label><input id="c1"></div>
<div data-automation-id="formField-c2"><label for="c2">Company</label><input id="c2"></div>
<div data-automation-id="formField-sd" style="position:relative;width:200px"><label for="sd-m">Start Date</label>
  <input id="sd-m" data-automation-id="dateSectionMonth-input" aria-label="Month" size="2">/<input id="sd-d" data-automation-id="dateSectionDay-input" aria-label="Day" size="2">/<input id="sd-y" data-automation-id="dateSectionYear-input" aria-label="Year" size="4">
  <div style="position:absolute;inset:0;background:transparent"></div></div>
<section><h2 id="af">Autofill with Resume</h2><div class="zone"><div><input id="af-in" type="file" aria-labelledby="af"></div></div><div>Alex_Moreno_Resume.pdf</div></section>
<fieldset data-automation-id="formField-dis"><legend>Please check one of the boxes below:</legend>
  <div><input type="checkbox" id="d1" aria-labelledby="d1-t"><span id="d1-t" style="cursor:pointer">Yes, I have a disability</span></div>
  <div><input type="checkbox" id="d2" aria-labelledby="d2-t"><span id="d2-t" style="cursor:pointer">No, I do not have a disability</span></div>
  <div><input type="checkbox" id="d3" aria-labelledby="d3-t"><span id="d3-t" style="cursor:pointer">I do not want to answer</span></div></fieldset>
</form><script>
  // Workday-like boxes: the model follows a real click on the box only (the text is no label, a scripted click
  // flips the DOM alone), and the DOM follows the model 150 ms later.
  const dis = { d1: false, d2: false, d3: false }; window.disModel = { ...dis };
  for (const id of Object.keys(dis)) document.getElementById(id).addEventListener('click', (e) => {
    if (!e.isTrusted) return;
    e.preventDefault(); dis[id] = !dis[id];
    setTimeout(() => { for (const k in dis) document.getElementById(k).checked = dis[k]; window.disModel = { ...dis }; }, 150);
  });
  const c2 = document.getElementById('c2');
  c2.addEventListener('change', () => { const fresh = document.createElement('input'); fresh.id = 'c2'; fresh.value = c2.value; c2.replaceWith(fresh); fresh.focus(); });
  const m = document.getElementById('sd-m'), d = document.getElementById('sd-d'), y = document.getElementById('sd-y');
  m.addEventListener('input', () => { if (m.value.length >= 2) { const rest = m.value.slice(2); m.value = m.value.slice(0, 2); d.focus(); if (rest) { d.value = rest; d.dispatchEvent(new Event('input')); } } });
  d.addEventListener('input', () => { if (d.value.length >= 2) { const rest = d.value.slice(2); d.value = d.value.slice(0, 2); y.focus(); if (rest) y.value = rest; } });
</script></body></html>`);
  const twins = (await scanPage(page2)).filter(c => c.label === 'Company');
  const r2 = await fillPage(page2, [{ id: twins[1].id, label: 'Company', value: 'Acme' }, { label: 'Start Date', value: '06/15/2026' }, { label: 'Please check one of the boxes below:', value: 'No, I do not have a disability' }]);
  const got2 = Object.fromEntries(r2.results.map(r => [r.item.label, r]));
  ok('fill: a redrawn twin is read back at its own place, not the first of its label', () => {
    assert.ok(got2['Company'].ok, got2['Company'].why); assert.equal(got2['Company'].now, 'Acme');
    assert.equal(r2.after.filter(c => c.label === 'Company')[0].value, '', 'the first Company stays empty');
  });
  ok('fill: a Workday date under a layer is focused and typed, not clicked', () => {
    assert.ok(got2['Start Date'].ok, got2['Start Date'].why); assert.equal(String(got2['Start Date'].now).replace(/\D/g, ''), '06152026');
  });
  await okAsync('fill: a Workday box is clicked itself, and the site\'s own state follows, not just the DOM', async () => {
    const d = got2['Please check one of the boxes below:'];
    assert.ok(d.ok, d.why); assert.match(String(d.now), /No, I do not/);
    assert.deepEqual(await page2.evaluate(() => window.disModel), { d1: false, d2: true, d3: false }, 'the site\'s model, not only the box');
  });
  ok('scan: an upload reads its file name from the box around it, up to a few levels', () => {
    const af = r2.after.find(c => c.label === 'Autofill with Resume');
    assert.equal(af?.kind, 'file'); assert.equal(af?.value, 'Alex_Moreno_Resume.pdf');
  });
  // October 31: Workday takes the file from its input and names it only once the upload is done.
  const dir3 = join(process.env.JOB_SEARCH_ROOT, 'data', 'jobs', '8'), resume3 = join(dir3, 'Resume.pdf');
  mkdirSync(dir3, { recursive: true });
  writeFileSync(resume3, '%PDF-1.4 fixture');
  const page3 = await browser.newPage();
  await page3.setContent(`<!doctype html><html><body><form><div data-automation-id="formField-cv"><label id="cv3-l">Resume/CV</label>
<div data-automation-id="file-upload-drop-zone" aria-labelledby="cv3-l">Upload a file (5MB max).<input id="cv3" type="file" style="display:none"><div id="cv3-done"></div></div></div>
</form><script>document.getElementById('cv3').addEventListener('change', (e) => { const n = e.target.files[0].name; e.target.value = ''; setTimeout(() => { document.getElementById('cv3-done').textContent = n + ' Successfully Uploaded'; }, 3000); });</script></body></html>`);
  const r3 = await fillPage(page3, [{ label: 'Resume/CV', value: resume3 }]);
  ok('fill: a Workday upload is read back once the page names the file, not before', () => {
    assert.ok(r3.results[0].ok, r3.results[0].why); assert.equal(r3.results[0].now, 'Resume.pdf');
  });
  rmSync(dir3, { recursive: true, force: true });
  const pageUp = await browser.newPage();
  await pageUp.setContent('<!doctype html><html><body><form><label for="up">Upload</label><input id="up" type="file"></form></body></html>');
  const rUp = await fillPage(pageUp, [{ label: 'Upload', value: '/etc/hosts' }]);
  await okAsync('fill: a file that is not one of the job\'s files is refused and the input stays empty', async () => {
    assert.ok(!rUp.results[0].ok);
    assert.match(rUp.results[0].why || '', /not one of the job's files/);
    assert.equal(await pageUp.locator('#up').inputValue(), '');
  });
  const evilDir = mkdtempSync(join(tmpdir(), 'apply-evil-'));
  mkdirSync(join(evilDir, 'x', 'jobs', '7'), { recursive: true });
  writeFileSync(join(evilDir, 'outside.txt'), 'SECRET');
  symlinkSync(join(evilDir, 'outside.txt'), join(evilDir, 'x', 'jobs', '7', 'resume.pdf'));
  process.env.JOB_SEARCH_UPLOADS = join(evilDir, 'uploads');
  const pageEvil = await browser.newPage();
  await pageEvil.setContent('<!doctype html><html><body><form><label for="up">Upload</label><input id="up" type="file"></form></body></html>');
  const rEvil = await fillPage(pageEvil, [{ label: 'Upload', value: join(evilDir, 'x', 'jobs', '7', 'resume.pdf') }]);
  delete process.env.JOB_SEARCH_UPLOADS;
  await okAsync('fill: a job-shaped path outside the jobs that links elsewhere is refused before any copy', async () => {
    assert.ok(!rEvil.results[0].ok);
    assert.match(rEvil.results[0].why || '', /not one of the job's files/);
    assert.equal(await pageEvil.locator('#up').inputValue(), '');
    assert.ok(!existsSync(join(evilDir, 'uploads')), 'nothing in the uploads folder');
  });
  rmSync(evilDir, { recursive: true, force: true });
  const page4 = await browser.newPage();
  await page4.setContent(`<!doctype html><html><body><form><label for="sal">Desired salary</label><input id="sal" oninput="this.value = this.value.replace(/\\D/g, '')"></form></body></html>`);
  const r4 = await fillPage(page4, [{ label: 'Desired salary', value: '90K' }]);
  ok('fill: "90K" in a box that takes digits only goes in as 90000 (October 31)', () => {
    assert.ok(r4.results[0].ok, r4.results[0].why); assert.equal(r4.results[0].now, '90000'); assert.equal(r4.results[0].control.picked, '90000');
  });
  // October 31: a Workday box shows its click late. Clicked again, forced and scripted before
  // then, the box was read as held while Workday's own state was empty.
  const page6 = await browser.newPage();
  await page6.setContent(`<!doctype html><html><body><form>
<fieldset data-automation-id="formField-dis6"><legend>Please check one of the boxes below:</legend>
  <div><input type="checkbox" id="e1" aria-labelledby="e1-t"><span id="e1-t">Yes, I have a disability</span></div>
  <div><input type="checkbox" id="e2" aria-labelledby="e2-t"><span id="e2-t">No, I do not have a disability</span></div></fieldset>
</form><script>
  const model = { e1: false, e2: false }; window.model6 = { ...model };
  for (const id of Object.keys(model)) document.getElementById(id).addEventListener('click', (e) => {
    if (!e.isTrusted) return;
    e.preventDefault(); model[id] = !model[id]; window.model6 = { ...model };
    setTimeout(() => { for (const k in model) document.getElementById(k).checked = model[k]; }, 600);
  });
</script></body></html>`);
  const r6 = await fillPage(page6, [{ label: 'Please check one of the boxes below:', value: 'No, I do not have a disability' }]);
  await okAsync('fill: a Workday box that shows its click late is waited for, not clicked again or ticked by script', async () => {
    assert.ok(r6.results[0].ok, r6.results[0].why);
    assert.deepEqual(await page6.evaluate(() => window.model6), { e1: false, e2: true }, 'the site\'s model, not only the box');
  });
  // SmartRecruiters' screening page (October 31): a question the page names only by an id, Yes/No
  // drawn with roles and no inputs, a list whose options' words sit in a shadow root.
  const page5 = await browser.newPage();
  await page5.setContent(`<!doctype html><html><body><form>
<div><input role="combobox" name="question_f61076c8-eb93-4274-94fb-8e6a4bd89b21" title="What school do you currently attend?"></div>
<div role="radiogroup" aria-label="Are you legally authorized to work?"><div role="radio" aria-checked="false" tabindex="0">Yes</div><div role="radio" aria-checked="false" tabindex="-1">No</div></div>
<div><label id="g-l">Gender</label><button type="button" id="g" aria-haspopup="listbox" aria-labelledby="g-l" aria-controls="g-list">Select</button>
<div id="g-list" role="listbox" hidden><sr-opt role="option" data-t="Male"></sr-opt><sr-opt role="option" data-t="Female"></sr-opt></div></div>
</form><script>
  customElements.define('sr-opt', class extends HTMLElement { connectedCallback() { if (!this.shadowRoot) this.attachShadow({ mode: 'open' }).textContent = this.dataset.t; } });
  for (const r of document.querySelectorAll('[role=radio]')) r.addEventListener('click', () => { for (const o of r.parentElement.children) o.setAttribute('aria-checked', String(o === r)); });
  const g = document.getElementById('g'), list = document.getElementById('g-list');
  g.addEventListener('click', () => { list.hidden = false; });
  for (const o of list.children) o.addEventListener('click', () => { g.textContent = o.dataset.t; list.hidden = true; });
</script></body></html>`);
  const s5 = await scanPage(page5);
  ok('scan: a question named only by an id takes the name Playwright reads; Yes/No drawn with roles is a radio (October 31)', () => {
    assert.ok(s5.find(c => c.label === 'What school do you currently attend?'), s5.map(c => c.label).join(' | '));
    const auth = s5.find(c => c.label === 'Are you legally authorized to work?');
    assert.equal(auth?.kind, 'radio'); assert.deepEqual(auth?.options, ['Yes', 'No']);
  });
  const r5 = await fillPage(page5, [{ label: 'Are you legally authorized to work?', value: 'Yes' }, { label: 'Gender', value: 'Male' }]);
  ok('fill: a role-drawn Yes/No is clicked and read back; a list\'s shadow-root options are picked by their words', () => {
    for (const r of r5.results) assert.ok(r.ok, `${r.item.label}: ${r.why} ${JSON.stringify(r.options || [])}`);
    assert.equal(r5.results[0].now, 'Yes'); assert.equal(r5.results[1].now, 'Male');
  });
  // form.mjs page, November 1: what the agents grepped saved snapshots for (the step, buttons, an open list's
  // options, alerts, two Work Experiences' twin boxes), read off a Workday-like page, each clicked by its id.
  const page7 = await browser.newPage();
  await page7.setContent(`<!doctype html><html><body>
<header><button>Settings</button><nav><button>Candidate Home</button></nav></header>
<main><h2>Developer I</h2>
<div aria-label="Application Progress"><ul>
  <li><div>completed step 1 of 3</div><div>My Information</div></li>
  <li><div>current step 2 of 3</div><div>My Experience</div></li>
  <li><div>step 3 of 3</div><div>Review</div></li></ul></div>
<div role="alert">Errors Found: Enter a job title</div>
<form><h3>Work Experience 1</h3><div data-automation-id="formField-t1"><label for="t1">Job Title</label><input id="t1"></div><button type="button">Delete</button>
<h3>Work Experience 2</h3><div data-automation-id="formField-t2"><label for="t2">Job Title</label><input id="t2"></div><button type="button">Delete</button>
<div data-automation-id="formField-src"><label for="src">How Did You Hear About Us?</label><div data-automation-id="multiSelectContainer"><input id="src" aria-controls="src-list">
  <ul role="listbox" aria-label="items selected"><li role="option">Career Fair, press delete to clear value.</li></ul></div></div>
<div class="field"><p>Willing to relocate?</p><div><button type="button">Yes</button><button type="button">No</button></div></div>
<button type="button" id="back">Back</button><button type="button" id="save">Save and Continue</button></form></main>
<ul id="src-list" role="listbox" aria-label="Options Expanded"><li role="option">Career Fair</li><li role="option" id="jb">Job Board</li><li role="option">Website</li></ul>
<div role="dialog" aria-label="Cookies"><p>We use cookies.</p><button>Accept</button></div>
<script>document.getElementById('save').onclick = () => { window.saved = 1; }; document.getElementById('jb').onclick = () => { window.picked = 'Job Board'; };</script>
</body></html>`);
  const p7 = await readPage(page7);
  const v7 = p7.view;
  ok('page: the step it is on, its headings and the site\'s alert', () => {
    assert.equal(v7.step, 'Step 2 of 3 My Experience');
    assert.deepEqual(v7.headings, ['Developer I', 'Work Experience 1', 'Work Experience 2']);
    assert.deepEqual(v7.alerts, ['Errors Found: Enter a job title']);
  });
  ok('page: the form\'s buttons by their words, not the site\'s header, a Yes/No question or a dialog\'s', () => {
    assert.deepEqual(v7.buttons.map(b => b.words), ['Delete', 'Delete', 'Back', 'Save and Continue']);
    assert.equal(v7.dialog.name, 'Cookies'); assert.deepEqual(v7.dialog.buttons.map(b => b.words), ['Accept']);
    assert.ok(p7.fields.find(c => c.kind === 'buttons' && c.label === 'Willing to relocate?'), 'the Yes/No pair stays a question');
  });
  ok('page: the open list with its options and its box; Workday\'s picked pill is no open list', () => {
    assert.equal(v7.list.label, 'How Did You Hear About Us?'); assert.equal(v7.list.total, 3);
    assert.deepEqual(v7.list.options.map(o => o.words), ['Career Fair', 'Job Board', 'Website']);
  });
  ok('page: twin labels each carry the heading above them', () => {
    const titles = p7.fields.filter(c => c.label === 'Job Title');
    assert.deepEqual(titles.map(c => v7.sections[c.id]), ['Work Experience 1', 'Work Experience 2']);
    assert.equal(Object.keys(v7.sections).length, 2, 'a label said once has no section');
  });
  const lines7 = pageLines(9, 'https://x/apply', p7.fields, v7, '');
  ok('pageLines: the step, alert, list, dialog and buttons said around the controls, each by its id', () => {
    const save = v7.buttons.find(b => b.words === 'Save and Continue');
    assert.equal(lines7[1], 'Step: Step 2 of 3 My Experience');
    assert.ok(lines7.includes('Alert: "Errors Found: Enter a job title"'));
    assert.ok(lines7.some(l => l.startsWith('Open list "How Did You Hear About Us?", 3 options: ') && l.includes('"Job Board"')), lines7.join('\n'));
    assert.ok(lines7.some(l => l.startsWith('Dialog "Cookies": "We use cookies. Accept"; its buttons: ')));
    assert.ok(lines7.includes(`Buttons: ${v7.buttons.map(b => `${b.id} ${JSON.stringify(b.words)}`).join(', ')}`) && lines7.join('\n').includes(`${save.id} "Save and Continue"`));
    assert.deepEqual(lines7.filter(l => l.startsWith('{"')).map(l => JSON.parse(l)).filter(c => c.label === 'Job Title').map(c => c.section), ['Work Experience 1', 'Work Experience 2']);
  });
  await okAsync('page: a button and an option clicked by the target it prints (the browser tools take a selector)', async () => {
    const save = v7.buttons.find(b => b.words === 'Save and Continue'), jb = v7.list.options.find(o => o.words === 'Job Board');
    for (const id of [save.id, jb.id]) {
      assert.ok(await page7.$(`[data-apply-id="${id}"]`), id);
      await page7.locator(`[data-apply-id="${id}"]`).click();
    }
    assert.deepEqual(await page7.evaluate(() => [window.saved, window.picked]), [1, 'Job Board']);
  });
  await okAsync('page: ids hold from one read to the next, so a fill or a click finds what page printed', async () => {
    const again = await readPage(page7);
    assert.deepEqual(again.view.buttons.map(b => b.id), v7.buttons.map(b => b.id));
    assert.deepEqual(again.fields.map(c => c.id), p7.fields.map(c => c.id));
  });
  // iCIMS keeps the form in an iframe: the step is "(Current Step)", and a click's target enters the frame.
  const page8 = await browser.newPage();
  await page8.setContent(`<!doctype html><html><body><h1>Careers</h1><iframe id="icims_content_iframe" srcdoc='<html><body><ul>
<li aria-label="Candidate Profile (Completed Step)">Step 1 of 4. Candidate Profile(Completed Step)</li>
<li aria-label="Candidate Questions (Current Step)">Step 2 of 4. Candidate Questions(Current Step)</li></ul>
<form><label for="a">Phone</label><input id="a"><label for="b">City</label><input id="b">
<input type="submit" value="Next" onclick="event.preventDefault(); window.top.nexted = 1"></form></body></html>'></iframe></body></html>`);
  await page8.waitForFunction(() => document.querySelector('iframe').contentDocument?.querySelector('form'));
  const frame8 = await formFrame(page8);
  const p8 = await readPage(frame8);
  const lead = await frameTarget(frame8);
  await okAsync('page in an iframe: the step, the Next button, and a target that enters the frame', async () => {
    assert.notEqual(frame8, page8.mainFrame());
    assert.equal(p8.view.step, 'Step 2 of 4. Candidate Questions');
    assert.equal(lead, 'iframe#icims_content_iframe >> internal:control=enter-frame >> ');
    const next = p8.view.buttons.find(b => b.words === 'Next');
    assert.ok(next, JSON.stringify(p8.view.buttons));
    assert.ok(await page8.$(`${lead}[data-apply-id="${next.id}"]`), 'found from the page, as the browser tools look');
    await page8.locator(`${lead}[data-apply-id="${next.id}"]`).click();
    assert.equal(await page8.evaluate(() => window.nexted), 1);
    const lines8 = pageLines(4, 'https://x', p8.fields, p8.view);
    assert.equal(lines8.at(-2), 'Press any of them by its id: form.mjs press 4 <id>');
    assert.equal(lines8.at(-1), `Next: form.mjs fill 4 '[{"label":"…","value":"…","source":"…"}]' --press ${next.id}   ("Next")`);
  });
  // fill --press, November 1: the step button pressed, the page waited for by what changes, never the submit control.
  const page10 = await browser.newPage();
  await page10.setContent(`<!doctype html><html><body><main>
<div aria-label="Application Progress"><ul><li><div>current step 2 of 3</div><div>My Experience</div></li></ul></div>
<form id="f"><label for="t">Job Title</label><input id="t"><button type="button" id="back">Back</button><button type="button" id="save">Save and Continue</button></form></main>
<script>
document.getElementById('save').onclick = () => setTimeout(() => {
  document.querySelector('main').innerHTML = '<div aria-label="Application Progress"><ul><li><div>current step 3 of 3</div><div>Review</div></li></ul></div><h2>Review</h2><button type="button" id="sub">Submit</button>';
  document.getElementById('sub').onclick = () => { window.submitted = 1; };
}, 300);
</script></body></html>`);
  const p10 = await readPage(page10);
  const save10 = p10.view.buttons.find(b => b.words === 'Save and Continue');
  ok('nextLines: the page\'s one forward button, as a ready fill --press', () => {
    assert.equal(forwardButton(p10.view)?.id, save10.id);
    assert.equal(pageLines(3, 'https://x', p10.fields, p10.view).at(-1), `Next: form.mjs fill 3 '[{"label":"…","value":"…","source":"…"}]' --press ${save10.id}   ("Save and Continue")`);
    assert.deepEqual(nextLines(3, { buttons: [{ id: 'f1', words: 'Next' }, { id: 'f2', words: 'Continue' }] }), [], 'two forwards: none named');
    assert.deepEqual(nextLines(3, { buttons: [{ id: 'f1', words: 'Next' }], dialog: { buttons: [] } }), [], 'a dialog open: none');
    assert.deepEqual(nextLines(3, { buttons: [{ id: 'f1', words: 'Next', disabled: true }] }), []);
    assert.deepEqual(nextLines(3, { buttons: [{ id: 'f1', words: 'Next' }] }, false), [`Next: form.mjs fill 3 '[]' --press f1   ("Next")`]);
  });
  ok('submit words: refused unless the page shows more steps after it (iCIMS\' Submit on step 2 of 4)', () => {
    for (const w of ['Submit', 'Submit Application', 'Send', 'Apply', 'Finish', 'Complete', 'Certify and Submit']) assert.ok(submitByWords(w, 'Step 3 of 3 Review'), w);
    assert.ok(!submitByWords('Submit', 'Step 2 of 4. Candidate Questions'));
    assert.ok(submitByWords('Submit', ''), 'no step said: refused');
    assert.ok(!submitByWords('Save and Continue', ''));
    assert.ok(moreSteps('Step 1 of 4') && !moreSteps('Step 4 of 4') && !moreSteps(''));
  });
  await okAsync('press: the step button is pressed, the next step waited for, then read', async () => {
    const t0 = Date.now();
    const r = await pressStep(page10, page10.mainFrame(), save10.id, { step: p10.view.step });
    assert.ok(r.pressed && r.changed, JSON.stringify(r));
    assert.ok(Date.now() - t0 < 3000, `${Date.now() - t0} ms`);
    assert.equal((await readPage(page10)).view.step, 'Step 3 of 3 Review');
  });
  await okAsync('press: the submit control is refused, and nothing is clicked', async () => {
    const sub = (await readPage(page10)).view.buttons.find(b => b.words === 'Submit');
    const r = await pressStep(page10, page10.mainFrame(), sub.id, { step: 'Step 3 of 3 Review' });
    assert.ok(!r.pressed && r.submit, JSON.stringify(r));
    assert.match(r.why, /submit control: --press never presses it/);
    assert.equal(await page10.evaluate(() => window.submitted), undefined);
  });
  await okAsync('press: an unknown id is refused with how to read the page again', async () => {
    const r = await pressStep(page10, page10.mainFrame(), 'f999');
    assert.ok(!r.pressed && !r.submit); assert.match(r.why, /form\.mjs page/);
  });
  await okAsync('press: an unchanged page is said within the cap', async () => {
    const page11 = await browser.newPage();
    await page11.setContent('<form><label for="a">Name</label><input id="a"><button type="button" onclick="window.n=1">Next</button></form>');
    const next = (await readPage(page11)).view.buttons[0];
    const t0 = Date.now();
    const r = await pressStep(page11, page11.mainFrame(), next.id, { cap: 1500 });
    assert.ok(r.pressed && !r.changed, JSON.stringify(r));
    assert.ok(Date.now() - t0 < 2500);
    assert.equal(await page11.evaluate(() => window.n), 1);
    await page11.close();
  });
  await okAsync('press: a dialog the press brings is printed with its buttons, and no Next', async () => {
    const page12 = await browser.newPage();
    await page12.setContent(`<form><label for="a">Name</label><input id="a"><button type="button" id="go">Continue</button></form>
<script>document.getElementById('go').onclick = () => setTimeout(() => document.body.insertAdjacentHTML('beforeend', '<div role="dialog" aria-label="Are you sure?"><p>Leave this step?</p><button>Leave</button><button>Stay</button></div>'), 200);</script>`);
    const p = await readPage(page12);
    const r = await pressStep(page12, page12.mainFrame(), p.view.buttons[0].id);
    assert.ok(r.pressed && r.changed);
    const after = await readPage(page12);
    const lines = pageLines(1, 'https://x', after.fields, after.view);
    assert.ok(lines.some(l => l.startsWith('Dialog "Are you sure?"') && l.includes('"Leave"') && l.includes('"Stay"')), lines.join('\n'));
    assert.ok(!lines.some(l => l.startsWith('Next:')));
    await page12.close();
  });
  await okAsync('press in an iframe (iCIMS): its Submit on step 2 of 4 moves on, through the frame', async () => {
    const page13 = await browser.newPage();
    await page13.setContent(`<!doctype html><html><body><iframe id="icims_content_iframe" srcdoc='<html><body><ul><li aria-label="Candidate Questions (Current Step)">Step 2 of 4. Candidate Questions(Current Step)</li></ul>
<form><label for="a">Phone</label><input id="a"><input type="submit" value="Submit" onclick="event.preventDefault(); setTimeout(() => { document.body.innerHTML = &quot;<h2>Step 3 of 4. EEO</h2><label for=g>Gender</label><input id=g>&quot;; }, 200)"></form></body></html>'></iframe></body></html>`);
    await page13.waitForFunction(() => document.querySelector('iframe').contentDocument?.querySelector('form'));
    const f = await formFrame(page13);
    const p = await readPage(f);
    const sub = p.view.buttons.find(b => b.words === 'Submit');
    const r = await pressStep(page13, f, sub.id, { step: p.view.step });
    assert.ok(r.pressed && r.changed, JSON.stringify(r));
    assert.ok((await scanPage(await formFrame(page13))).some(c => c.label === 'Gender'));
    await page13.close();
  });
  // A thank-you page has no controls: page says what it says, so a Send's outcome needs no snapshot.
  const page9 = await browser.newPage();
  await page9.setContent(`<!doctype html><html><body><header>Acme Careers</header><main><h2>Application Submitted</h2><p>Thank you for applying! We received your application.</p></main></body></html>`);
  const p9 = await readPage(page9);
  ok('page with no controls: the page\'s words, for an outcome or a sign-in', () => {
    const lines = pageLines(5, 'https://x/done', p9.fields, p9.view);
    assert.equal(lines.at(-1), 'No controls here. The page says: "Application Submitted Thank you for applying! We received your application."');
    assert.ok(!lines.some(l => l.startsWith('Click any')), 'nothing to click by id');
  });
} finally {
  await browser.close();
}

// --- form.mjs page, fill and drop, with no browser ---

ok('form: page, fill and drop are subcommands', () => { for (const s of ['page', 'fill', 'drop']) assert.ok(SUBS.includes(s), s); });

{
  const root = makeRoot();
  try {
    let r = form(root, 'page', '7');
    ok('form page: with no browser, says the job\'s tab is not open and how to begin', () => { assert.notEqual(r.status, 0); assert.match(r.stdout + r.stderr, /tab is not open.*form\.mjs begin 7/); });
    r = form(root, 'fill', '7', '[{"label":"First Name","value":"Ada"}]');
    ok('form fill: with no browser, the same', () => { assert.notEqual(r.status, 0); assert.match(r.stdout + r.stderr, /tab is not open.*form\.mjs begin 7/); });
    r = form(root, 'fill', '7', 'not json');
    ok('form fill: bad JSON is refused', () => assert.notEqual(r.status, 0));

    prepared(root, 7, [Q.first, Q.salary, Q.guess, { label: 'Password', kind: 'text', required: true, value: null, source: 'form' }, { label: 'Enter the text in image above', kind: 'text', required: true, value: null, source: 'form' }, { label: 'Middle Name', kind: 'text', required: true, value: null, source: 'form' }]);
    const run = () => JSON.parse(readFileSync(join(root, 'data', 'jobs', '7', 'run.json'), 'utf8'));
    ok('record: a password row is never recorded', () => assert.ok(!run().agent.pages[0].questions.some(q => /password/i.test(q.label))));
    r = form(root, 'finish', '7');
    ok('form finish: names each open row and how to drop or ask it', () => {
      assert.equal(r.status, 0, r.stderr);
      assert.match(r.stdout, /5 questions, 1 drafted, 2 open, 1 marked unsure/);
      assert.match(r.stdout, /open, going to their phone as unanswered: "Enter the text in image above", "Middle Name"/);
      assert.match(r.stdout, /form\.mjs drop 7 "<label>"/);
    });
    r = form(root, 'drop', '7', 'Enter the text in image above', 'Middle Name', 'Not there');
    ok('form drop: the rows go off the record, the record is finished again, the missing one is said', () => {
      assert.equal(r.status, 0, r.stderr);
      assert.match(r.stdout, /off the record: "Enter the text in image above", "Middle Name"/);
      assert.match(r.stdout, /! not on the record: "Not there"/);
      assert.match(r.stdout, /3 questions, 1 drafted, 0 open, 1 marked unsure/);
      assert.doesNotMatch(r.stdout, /going to their phone/);
      const q = run().agent.pages[0].questions.map(x => x.label);
      assert.deepEqual(q, ['First name', 'Salary expectations', 'Years of dbt']);
      assert.ok(JSON.stringify(run().morrow).includes('Took off the record'));
    });
    r = form(root, 'drop', '7', 'on');
    ok('form drop: a label inside another\'s words, not as a whole word, takes nothing (October 31)', () => {
      assert.notEqual(r.status, 0); assert.match(r.stdout + r.stderr, /no recorded question named "on"/);
      assert.deepEqual(run().agent.pages[0].questions.map(x => x.label), ['First name', 'Salary expectations', 'Years of dbt']);
    });
    r = form(root, 'drop', '7', 'Nothing here');
    ok('form drop: a label not recorded is refused', () => { assert.notEqual(r.status, 0); assert.match(r.stdout + r.stderr, /no recorded question named "Nothing here"/); });
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
}
