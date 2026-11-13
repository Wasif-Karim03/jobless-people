// tests/apply-fill-misses.test.mjs — the fill misses of November 1, one fixture each (cost-plan Round 2, item 3): each
// page is drawn the way the site behaved for the agents, and fillPage sets and reads it back. Needs Chromium.
import { pass, fail } from './helpers.mjs';
import assert from 'node:assert';
import { join } from 'path';
import { mkdirSync, writeFileSync } from 'fs';
import { chromium } from 'playwright';
import { fillPage } from '../lib/apply/fill.mjs';

const okAsync = async (name, fn) => { try { await fn(); pass(name); } catch (e) { fail(`${name} — ${e.message}`); } };
// One of the job's own files: a fill uploads nothing else (lib/apply/upload.mjs confinedUpload).
const job = join(process.env.JOB_SEARCH_ROOT, 'data', 'jobs', '7');
mkdirSync(job, { recursive: true });
const resume = join(job, 'Alex_Moreno_Resume.pdf');
writeFileSync(resume, '%PDF-1.4 fixture');

// Each page is served at the site's own address, so fill sees the host it saw.
const at = async (page, url, html) => {
  await page.route(url, route => route.fulfill({ contentType: 'text/html', body: `<!doctype html><html><body>${html}</body></html>` }));
  await page.goto(url);
};
const one = (results) => { const [r] = results; return r.ok ? 'ok' : r.why; };

const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage();

  // Workday's Autofill with Resume: once uploaded, the drop zone goes and the file shows with a Delete button.
  await okAsync('fill: an upload whose box goes after it, the page naming the file, holds (Workday Autofill with Resume)', async () => {
    await at(page, 'https://acme.wd5.myworkdayjobs.com/careers/job/x/apply/autofillWithResume', `<div data-automation-id="formField-resume" id="zone">
      <label for="up">Autofill with Resume</label><input type="file" id="up" data-automation-id="file-upload-input-ref"></div>
      <script>document.getElementById('up').onchange = (e) => { const n = e.target.files[0].name; setTimeout(() => {
        document.getElementById('zone').outerHTML = '<div><span>' + n + '</span> <span>Successfully Uploaded</span><button aria-label="Delete ' + n + '">x</button></div>'; }, 300); };</script>`);
    const { results } = await fillPage(page.mainFrame(), [{ label: 'Autofill with Resume', value: resume }]);
    assert.equal(one(results), 'ok');
  });

  // SuccessFactors: typed words and Enter leave the list empty; an option takes only by a click.
  await okAsync('fill: a SuccessFactors list is opened and its option clicked, never typed', async () => {
    await at(page, 'https://career4.successfactors.com/portalcareer?x=1', `<label for="st">State / Province</label>
      <input id="st" role="combobox" aria-controls="lb" aria-expanded="false" autocomplete="off"><ul id="lb" role="listbox" hidden></ul>
      <script>const st = document.getElementById('st'), lb = document.getElementById('lb');
      st.onclick = () => { lb.innerHTML = '<li role="option">Ohio</li><li role="option">Oregon</li>'; lb.hidden = false; st.setAttribute('aria-expanded', 'true');
        for (const o of lb.children) o.onclick = () => { st.value = o.textContent; lb.hidden = true; }; };
      st.onkeydown = (e) => { e.preventDefault(); };</script>`);
    const { results } = await fillPage(page.mainFrame(), [{ label: 'State / Province', value: 'Ohio' }]);
    assert.equal(one(results), 'ok');
    assert.equal(await page.inputValue('#st'), 'Ohio');
  });

  // iBegin: the pick shows in the list's words, its own box stays empty.
  await okAsync('fill: a list whose pick shows in its words, its box empty, holds it (iBegin Current Country)', async () => {
    await at(page, 'https://careers.hooli.com/candidate/next/en-US/register', `<label for="cc">Current Country</label>
      <div class="ng-select"><span class="ng-value"></span><input id="cc" role="combobox" aria-controls="cl" autocomplete="off"></div><div id="cl" role="listbox"></div>
      <script>const cc = document.getElementById('cc'), cl = document.getElementById('cl');
      cc.onfocus = cc.onclick = () => { cl.innerHTML = '<div role="option">India</div><div role="option">United States</div>';
        for (const o of cl.children) o.onclick = () => { document.querySelector('.ng-value').textContent = o.textContent; cc.value = ''; cl.innerHTML = ''; }; };
      cc.onkeydown = (e) => { if (e.key === 'Enter') e.preventDefault(); };</script>`);
    const { results } = await fillPage(page.mainFrame(), [{ label: 'Current Country', value: 'United States' }]);
    assert.equal(one(results), 'ok');
    assert.equal(await page.textContent('.ng-value'), 'United States');
  });

  // Phenom: a field set before it redraws the radio group, and the scan's tags go with the old one.
  await okAsync('fill: a radio group the site redrew since the page was read is found again by its label (Phenom)', async () => {
    await at(page, 'https://careers.initech.com/us/en/apply?jobSeqNo=X', `<label for="fn">First Name</label><input id="fn"><div id="g"></div>
      <script>const draw = () => { document.getElementById('g').innerHTML = '<fieldset><legend>Have you previously worked for Initech?</legend>'
        + '<input type="radio" name="tw" id="ty"><label for="ty">Yes</label><input type="radio" name="tw" id="tn"><label for="tn">No</label></fieldset>'; };
      draw(); document.getElementById('fn').oninput = draw;</script>`);
    const t0 = Date.now();
    const { results } = await fillPage(page.mainFrame(), [{ label: 'First Name', value: 'Alex' }, { label: 'Have you previously worked for Initech?', value: 'No' }]);
    assert.deepEqual(results.map(r => r.ok ? 'ok' : r.why), ['ok', 'ok']);
    assert.equal(await page.isChecked('#tn'), true);
    assert.ok(Date.now() - t0 < 8000, `took ${Date.now() - t0} ms`);
  });

  // ADP: State / Territory reads as a text box; typing does nothing, a click opens its list.
  await okAsync('fill: a box that is a list is opened and its option picked by its words (ADP State / Territory)', async () => {
    await at(page, 'https://workforcenow.adp.com/mascsr/applicant/x', `<label for="s">State / Territory</label><input id="s" readonly><div id="o"></div>
      <script>const s = document.getElementById('s'), o = document.getElementById('o');
      s.onclick = () => { o.innerHTML = '<div role="option">Ohio</div><div role="option">Oklahoma</div>'; for (const x of o.children) x.onclick = () => { s.value = x.textContent; o.innerHTML = ''; }; };</script>`);
    const { results } = await fillPage(page.mainFrame(), [{ label: 'State / Territory', value: 'Ohio' }]);
    assert.equal(one(results), 'ok');
    assert.equal(await page.inputValue('#s'), 'Ohio');
  });

  // November 1: the graduation box is a month box (YYYY-MM); the answers are TinyMCE editors, a frame each.
  await okAsync('fill: a month box takes 05/2026 as 2026-05, and a TinyMCE editor is a box typed into', async () => {
    await at(page, 'https://careers.globex.com/careers/ApplicationForm?jobId=1', `<label for="g">Graduation Month and Year</label><input type="month" id="g" required>
      <label for="t">Please list any extracurricular activities</label><textarea id="t" style="display:none"></textarea>
      <div class="tox tox-tinymce" role="application"><div role="menubar"><button role="menuitem">Edit</button><button role="menuitem">Insert</button></div><iframe></iframe></div>
      <script>const d = document.querySelector('iframe').contentDocument; d.open(); d.write('<body contenteditable="true"></body>'); d.close();</script>`);
    const items = [{ label: 'Graduation Month and Year', value: '05/2026' }, { label: 'Please list any extracurricular activities', value: 'President, Rock Climbing Club' }];
    const { results, after } = await fillPage(page.mainFrame(), items);
    assert.deepEqual(results.map(r => r.ok ? 'ok' : r.why), ['ok', 'ok']);
    assert.equal(await page.inputValue('#g'), '2026-05');
    assert.equal(await page.frameLocator('iframe').locator('body').innerText(), 'President, Rock Climbing Club');
    assert.equal(after.find(c => c.label === 'Please list any extracurricular activities').kind, 'textarea');
  });
} finally {
  await browser.close();
}
