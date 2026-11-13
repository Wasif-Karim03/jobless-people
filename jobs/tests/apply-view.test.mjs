// tests/apply-view.test.mjs — the live view (scripts/apply/view.mjs): it lists each Chrome's tabs, shows
// the Chromes side by side, streams them live, and passes a click, typing and Enter through. Headless
// Chromium on local pages.
import { pass, fail } from './helpers.mjs';
import assert from 'node:assert';
import { existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { chromium } from 'playwright';
import { viewServer, phoneServer } from '../scripts/apply/view.mjs';
import { phoneKey } from '../lib/apply/phone.mjs';
import { runFile } from '../lib/jobs/store.mjs';
import { chromeUserAgent } from '../lib/apply/browser.mjs';
import { request } from 'http';

// A raw request, so the Host header can be what a rebound name would send.
const raw = (port, path, headers, method = 'GET', body = '') => new Promise((done, failed) => {
  const r = request({ host: '127.0.0.1', port, path, method, headers }, (res) => { res.resume(); done(res.statusCode); });
  r.on('error', failed);
  r.end(body);
});

const PORT = 9557;

// The headless browser goes out under its plain Chrome name, read from the app's own version.
const app = mkdtempSync(join(tmpdir(), 'chrome-app-'));
mkdirSync(join(app, 'Contents', 'MacOS'), { recursive: true });
writeFileSync(join(app, 'Contents', 'Info.plist'), '<dict>\n\t<key>CFBundleShortVersionString</key>\n\t<string>156.0.8078.48</string>\n</dict>');
const ua = chromeUserAgent(join(app, 'Contents', 'MacOS', 'Google Chrome'));
try { assert.match(ua, / Chrome\/156\.0\.0\.0 Safari/); assert.doesNotMatch(ua, /Headless/); pass('headless browser: a plain Chrome user agent, from its version'); } catch (e) { fail(`headless browser: user agent ${ua}`); }
try { assert.equal(chromeUserAgent(join(app, 'nowhere', 'MacOS', 'x')), null); pass('headless browser: no version, no override'); } catch (e) { fail(`headless browser: missing Info.plist — ${e.message}`); }
rmSync(app, { recursive: true, force: true });

if (!existsSync(chromium.executablePath())) {
  pass('live view: skipped, Chromium is not installed');
} else {
  // Two Chromes up and a third down, as the companion's slots can be.
  const browser = await chromium.launch({ headless: true, args: [`--remote-debugging-port=${PORT}`] });
  const other = await chromium.launch({ headless: true, args: [`--remote-debugging-port=${PORT + 2}`] });
  const server = viewServer({ cdps: [PORT, PORT + 2, PORT + 4].map(p => `http://127.0.0.1:${p}`) });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    const page = await browser.newPage({ viewport: { width: 800, height: 600 } });
    await page.setContent('<title>Robot check</title><button id=b style="position:absolute;left:100px;top:100px;width:80px;height:40px" onclick="window.hit=1">Go</button><input id=t style="position:absolute;left:100px;top:200px" onkeydown="if(event.key===\'Enter\')window.entered=1">');
    const second = await other.newPage({ viewport: { width: 800, height: 600 } });
    await second.setContent('<title>Sign in</title><button style="position:absolute;left:100px;top:100px;width:80px;height:40px" onclick="window.hit=1">Go</button>');
    const chromes = await (await fetch(`${base}/tabs`)).json();
    try { assert.deepEqual(chromes.map(c => c.port), [PORT, PORT + 2]); pass('live view: lists each Chrome that is up, by its port'); } catch (e) { fail(`live view: Chromes ${JSON.stringify(chromes)}`); }
    const tab = chromes[0]?.tabs.find(t => t.title === 'Robot check');
    tab ? pass('live view: lists the tab by its title') : fail(`live view: tab not listed: ${JSON.stringify(chromes)}`);

    const res = await fetch(`${base}/frames?tab=${tab.id}`);
    const reader = res.body.getReader();
    let text = '';
    while (!text.includes('\n\n')) text += new TextDecoder().decode((await reader.read()).value);
    const frame = JSON.parse(text.slice(text.indexOf('data: ') + 6, text.indexOf('\n\n')));
    try { assert.ok(frame.img.length > 100); assert.equal(frame.w, 800); pass('live view: streams the page as frames, with its size'); } catch (e) { fail(`live view: frame — ${e.message}`); }
    // A second viewer of the same still page gets a frame at once, though the screencast sends none.
    const again = (await fetch(`${base}/frames?tab=${tab.id}`)).body.getReader();
    let more = '';
    const late = setTimeout(() => again.cancel(), 3000);
    while (!more.includes('\n\n')) { const r = await again.read(); if (r.done) break; more += new TextDecoder().decode(r.value); }
    clearTimeout(late);
    more.includes('\n\n') ? pass('live view: a still page shows at once, for a second viewer too') : fail('live view: no first frame for a second viewer');
    await again.cancel().catch(() => {});
    await reader.cancel();

    const input = (e) => fetch(`${base}/input?tab=${tab.id}`, { method: 'POST', body: JSON.stringify(e) });
    await input({ kind: 'mouse', type: 'mousePressed', x: 120, y: 110, clickCount: 1 });
    await input({ kind: 'mouse', type: 'mouseReleased', x: 120, y: 110, clickCount: 1 });
    await input({ kind: 'mouse', type: 'mousePressed', x: 110, y: 205, clickCount: 1 });
    await input({ kind: 'mouse', type: 'mouseReleased', x: 110, y: 205, clickCount: 1 });
    await input({ kind: 'text', text: 'ada@example.com' });
    await input({ kind: 'key', key: 'Enter', code: 'Enter' });
    const got = await page.evaluate(() => ({ hit: window.hit === 1, typed: t.value, entered: window.entered === 1 }));
    try { assert.deepEqual(got, { hit: true, typed: 'ada@example.com', entered: true }); pass('live view: their click, typing and Enter reach the page'); } catch (e) { fail(`live view: input — ${JSON.stringify(got)}`); }

    const viewPort = server.address().port;
    const fromElsewhere = await fetch(`${base}/input?tab=${tab.id}`, { method: 'POST', headers: { origin: 'http://evil.example' }, body: JSON.stringify({ kind: 'text', text: 'evil' }) });
    const typedAfter = await page.evaluate(() => t.value);
    try { assert.equal(fromElsewhere.status, 403); assert.equal(typedAfter, 'ada@example.com'); pass('live view: a request from another site is refused'); } catch (e) { fail(`live view: other site — ${fromElsewhere.status} ${typedAfter}`); }
    const rebound = await raw(viewPort, '/tabs', { host: `evil.example:${viewPort}` });
    try { assert.equal(rebound, 403); pass('live view: a rebound host name is refused'); } catch (e) { fail(`live view: rebound host — ${rebound}`); }
    const local = await raw(viewPort, '/tabs', { host: `localhost:${viewPort}`, origin: `http://localhost:${viewPort}` });
    try { assert.equal(local, 200); pass('live view: localhost by name, with its own origin, still works'); } catch (e) { fail(`live view: localhost — ${local}`); }

    // A drag puzzle: moves with the button held reach the page held, and the piece follows.
    await page.evaluate(() => {
      const d = document.createElement('div');
      d.style.cssText = 'position:absolute;left:300px;top:300px;width:50px;height:50px';
      document.body.append(d);
      let sx = null;
      d.addEventListener('pointerdown', (e) => { sx = e.clientX; d.setPointerCapture(e.pointerId); });
      addEventListener('pointermove', (e) => { if (sx !== null && e.buttons === 1) d.style.left = 300 + e.clientX - sx + 'px'; });
      addEventListener('pointerup', () => { sx = null; window.dragged = d.style.left; });
    });
    await input({ kind: 'mouse', type: 'mousePressed', x: 320, y: 320, clickCount: 1 });
    for (const x of [340, 370, 400]) await input({ kind: 'mouse', type: 'mouseMoved', x, y: 320, buttons: 1 });
    await input({ kind: 'mouse', type: 'mouseReleased', x: 400, y: 320, clickCount: 1 });
    const dragged = await page.evaluate(() => window.dragged);
    try { assert.equal(dragged, '380px'); pass('live view: a held drag moves the piece'); } catch (e) { fail(`live view: drag — ${dragged}`); }

    // The page they open: a pane per Chrome side by side, each live, and a click in one reaches its own Chrome.
    const viewer = await chromium.launch({ headless: true });
    try {
      const v = await viewer.newPage({ viewport: { width: 1400, height: 900 } });
      await v.goto(base);
      const live = (n) => v.waitForFunction((n) => document.querySelectorAll('main section img')[n]?.src.startsWith('data:'), n, { timeout: 10000 });
      await live(0); await live(1);
      const panes = await v.evaluate(() => [...document.querySelectorAll('main section')].map(s => { const r = s.getBoundingClientRect(); return { titles: [...s.querySelectorAll('nav button')].map(b => b.textContent), x: r.x, y: r.y }; }));
      try {
        assert.equal(panes.length, 2);
        assert.ok(panes[0].titles.includes('Robot check') && panes[1].titles.includes('Sign in'));
        assert.ok(panes[1].x > panes[0].x && panes[1].y === panes[0].y, 'side by side');
        pass('live view: every Chrome in its own pane, side by side, each live');
      } catch (e) { fail(`live view: panes — ${e.message} ${JSON.stringify(panes)}`); }
      await v.click('main section:nth-child(2) nav button:text-is("Sign in")');
      await v.waitForFunction(() => document.querySelectorAll('main section img')[1]?.src.startsWith('data:'), null, { timeout: 10000 });
      await v.click('main section:nth-child(2) nav button.size');
      const wide = await v.evaluate(() => { const [a, b] = [...document.querySelectorAll('main section')].map(s => s.getBoundingClientRect()); return { a: [a.y, a.width], b: [b.y, b.width], main: document.querySelector('main').clientWidth }; });
      try { assert.ok(wide.b[1] > wide.main * 0.9 && wide.b[0] < wide.a[0]); pass('live view: Bigger puts a pane across the top, the others below'); } catch (e) { fail(`live view: Bigger — ${JSON.stringify(wide)}`); }
      const box = await v.locator('main section:nth-child(2) img').boundingBox();
      await v.mouse.click(box.x + 140 * box.width / 800, box.y + 120 * box.height / 600);
      let hit = false;
      for (let i = 0; i < 30 && !hit; i++) { hit = await second.evaluate(() => window.hit === 1); if (!hit) await new Promise(r => setTimeout(r, 100)); }
      const first = await page.evaluate(() => window.hit);
      try { assert.ok(hit); pass('live view: a click in the second pane reaches the second Chrome'); } catch (e) { fail(`live view: second pane click — hit ${hit}, first page ${first}`); }
    } finally {
      await viewer.close();
    }

    // Their phone, on the Wi-Fi: one job's tab behind its key, only while its robot check is theirss.
    const root = mkdtempSync(join(tmpdir(), 'phone-view-'));
    const phone = phoneServer({ cdps: [PORT, PORT + 2].map(p => `http://127.0.0.1:${p}`), root });
    await new Promise(r => phone.listen(0, '127.0.0.1', r));
    const job = `http://127.0.0.1:${phone.address().port}/job/6`;
    const k = `?k=${phoneKey(6, root)}`;
    const record = (morrow) => { mkdirSync(join(root, 'data', 'jobs', '6'), { recursive: true }); writeFileSync(runFile(6, root), JSON.stringify({ key: '6', num: 6, events: [], tabId: tab.id, morrow })); };
    try {
      record({ ask: { id: 'ask-6-1', kind: 'robot', words: 'Robot check on the apply page' } });
      const codes = await Promise.all([`${job}?k=${'0'.repeat(32)}`, `${job}/tab?k=${phoneKey(7, root)}`, `${job}/tab`, `${job.replace('/6', '/7')}/tab${k}`].map(async u => (await fetch(u)).status));
      try { assert.deepEqual(codes, [404, 404, 404, 404]); pass('phone view: a wrong or missing key finds nothing'); } catch (e) { fail(`phone view: keys — ${codes}`); }
      const state = await (await fetch(`${job}/tab${k}`)).json();
      try { assert.deepEqual(state, { open: true, tab: tab.id }); pass('phone view: the key finds the job\'s own tab while its robot check is theirss'); } catch (e) { fail(`phone view: tab — ${JSON.stringify(state)}`); }

      // The page on a phone: a tap on the picture is a click on the job's page.
      await page.evaluate(() => { window.hit = 0; });
      const handset = await chromium.launch({ headless: true });
      try {
        const v = await (await handset.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 })).newPage();
        await v.goto(job + k);
        await v.waitForFunction(() => document.getElementById('live').src.startsWith('data:') && !document.getElementById('live').hidden, null, { timeout: 10000 });
        const box = await v.locator('#live').boundingBox();
        await v.tap('#live', { position: { x: 140 * box.width / 800, y: 120 * box.height / 600 } });
        let hit = false;
        for (let i = 0; i < 30 && !hit; i++) { hit = await page.evaluate(() => window.hit === 1); if (!hit) await new Promise(r => setTimeout(r, 100)); }
        try { assert.ok(hit); assert.ok(box.width <= 390); pass('phone view: the page fits the phone, and a tap on it clicks the job\'s page'); } catch (e) { fail(`phone view: tap — hit ${hit}, width ${box.width}`); }
        await page.evaluate(() => { t.value = ''; });
        await v.tap('#live', { position: { x: 110 * box.width / 800, y: 205 * box.height / 600 } });
        // November 1: a tap opens the keyboard on the line, and each key goes as it is typed.
        const focused = await v.evaluate(() => document.activeElement?.id);
        try { assert.equal(focused, 'type'); pass('phone view: a tap on the page opens the keyboard on the line'); } catch (e) { fail(`phone view: focus — ${focused}`); }
        await v.keyboard.type('adx');
        await v.keyboard.press('Backspace');
        await v.keyboard.type('a');
        let typed = '';
        for (let i = 0; i < 30 && typed !== 'ada'; i++) { typed = await page.evaluate(() => t.value); if (typed !== 'ada') await new Promise(r => setTimeout(r, 100)); }
        record({});
        await v.waitForFunction(() => document.getElementById('say').textContent === 'Done' && document.getElementById('live').hidden, null, { timeout: 10000 });
        pass('phone view: once the check is no longer theirs, the page says Done');
        try { assert.equal(typed, 'ada'); pass('phone view: the line types into the page'); } catch (e) { fail(`phone view: typed ${typed}`); }
      } finally {
        await handset.close();
      }
      const after = await Promise.all([fetch(`${job}/tab${k}`).then(r => r.json()), fetch(`${job}/input${k}`, { method: 'POST', body: '{"kind":"text","text":"x"}' }).then(r => r.status)]);
      try { assert.deepEqual(after, [{ open: false, tab: null }, 404]); pass('phone view: the key reaches nothing once the check is done'); } catch (e) { fail(`phone view: after — ${JSON.stringify(after)}`); }
    } finally {
      phone.closeAllConnections?.();
      phone.close();
      rmSync(root, { recursive: true, force: true });
    }
  } finally {
    server.closeAllConnections?.();
    server.close();
    await browser.close();
    await other.close();
  }
}
