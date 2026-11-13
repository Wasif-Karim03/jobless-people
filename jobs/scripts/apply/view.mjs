#!/usr/bin/env node
// The apply browser runs headless (lib/apply/browser.mjs), so it never takes his screen. When a robot
// check or a sign-in is his to do, he opens this page on the Mac: one pane per Chrome, side by side,
// each with its tabs, one live, his clicks, scrolling and typing passed through. Local only; it ends
// when its browsers do.
//
//   node scripts/apply/view.mjs        serves http://127.0.0.1:9334 (APPLY_VIEW_PORT) for the browser on CDP_PORT;
//                                      the first slot's view shows every slot's Chrome (SLOT_PORTS), and also
//                                      serves his phone on the Wi-Fi at PHONE_PORT, one job's tab behind its key
//                                      (lib/apply/phone.mjs)

import { createServer } from 'http';
import { CDP_PORT, VIEW_PORT, SLOT_PORTS } from '../../lib/apply/browser.mjs';
import { ROOT } from '../../lib/apply/jobs.mjs';
import { PHONE_PORT, keyFits, phoneOpen, isPrivatePeer, lanAddress } from '../../lib/apply/phone.mjs';
import { readJob } from '../../lib/jobs/store.mjs';
import { isMainModule } from '../../lib/shared/is-main-module.mjs';
import { assertApplicationAutomation } from '../../lib/shared/workflow-policy.mjs';

const KEYS = { Backspace: 8, Tab: 9, Enter: 13, Escape: 27, PageUp: 33, PageDown: 34, End: 35, Home: 36, ArrowLeft: 37, ArrowUp: 38, ArrowRight: 39, ArrowDown: 40, Delete: 46 };

const PAGE = `<!doctype html><html><head><meta charset=utf-8><title>Apply browser</title>
<style>
body{margin:0;font:14px -apple-system,system-ui,sans-serif;background:#f4f4f2;color:#222}
main{display:grid;grid-template-columns:repeat(var(--n,1),minmax(0,1fr));gap:8px;padding:8px;align-items:start}
section{min-width:0}
nav{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:8px}
nav button{border:1px solid #bbb;background:#fff;border-radius:6px;padding:6px 10px;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;cursor:pointer}
nav button.on{background:#222;color:#fff;border-color:#222}
nav button.size{margin-left:auto;background:none}
section.wide{grid-column:1/-1;order:-1}
main img{display:block;width:100%;outline:1px solid #ccc;cursor:default}
main img:focus{outline:2px solid #222}
p{margin:8px}
</style></head><body><main id=panes></main><script>
const panes = new Map(), main = document.getElementById('panes');
let placed = null;
function pane(port) {
  if (panes.has(port)) return panes.get(port);
  const p = { el: document.createElement('section'), nav: document.createElement('nav'), live: document.createElement('img'), tab: null, src: null, w: 0, h: 0, moved: 0 };
  const live = p.live;
  live.tabIndex = 0; live.alt = '';
  p.el.append(p.nav, live);
  // A puzzle is too small at a third of the screen: Bigger puts this pane across the top, the others below.
  p.size = document.createElement('button');
  p.size.className = 'size'; p.size.textContent = 'Bigger';
  p.size.onclick = () => { const wide = p.el.classList.toggle('wide'); p.size.textContent = wide ? 'Smaller' : 'Bigger'; };
  // One after another, so a press never lands after its release and fast typing keeps its order.
  p.queue = Promise.resolve();
  p.send = (e) => { const tab = p.tab; if (tab) p.queue = p.queue.then(() => fetch('/input?tab=' + tab, { method: 'POST', body: JSON.stringify(e) })).catch(() => {}); };
  const at = (ev) => ({ x: ev.offsetX * p.w / live.clientWidth, y: ev.offsetY * p.h / live.clientHeight });
  // The spot is read before the focus, and the focus doesn't scroll: a picture taller than the window moved
  // under the click and the press landed lower than the release.
  live.onmousedown = (ev) => { ev.preventDefault(); const spot = at(ev); p.down = spot; live.focus({ preventScroll: true }); p.send({ kind: 'mouse', type: 'mousePressed', ...spot, clickCount: ev.detail || 1 }); };
  live.onmouseup = (ev) => { p.down = null; p.send({ kind: 'mouse', type: 'mouseReleased', ...at(ev), clickCount: ev.detail || 1 }); };
  // Moves while the button is held carry it, so a drag puzzle's piece follows (October 30: they went as hovering).
  live.onmousemove = (ev) => { if (Date.now() - p.moved > 40) { p.moved = Date.now(); const spot = at(ev); if (p.down) p.down = spot; p.send({ kind: 'mouse', type: 'mouseMoved', ...spot, buttons: p.down ? 1 : 0 }); } };
  live.onwheel = (ev) => { ev.preventDefault(); p.send({ kind: 'wheel', ...at(ev), dx: ev.deltaX, dy: ev.deltaY }); };
  live.ondragstart = (ev) => ev.preventDefault();
  live.onkeydown = (ev) => {
    if (ev.metaKey && ev.key !== 'v') return;
    if (ev.key.length === 1 && !ev.ctrlKey && !ev.metaKey) { ev.preventDefault(); p.send({ kind: 'text', text: ev.key }); }
    else if (!ev.metaKey) { ev.preventDefault(); p.send({ kind: 'key', key: ev.key, code: ev.code }); }
  };
  panes.set(port, p);
  return p;
}
function show(p, id) {
  if (p.src) p.src.close();
  p.tab = id; p.src = null; p.live.removeAttribute('src');
  if (!id) return;
  p.src = new EventSource('/frames?tab=' + id);
  p.src.onmessage = (m) => { const f = JSON.parse(m.data); p.w = f.w; p.h = f.h; p.live.src = 'data:image/jpeg;base64,' + f.img; };
}
async function tabs() {
  let list = [];
  try { list = await (await fetch('/tabs')).json(); } catch {}
  for (const [port, p] of panes) if (!list.some(c => c.port === port)) { show(p, null); panes.delete(port); }
  // Panes are placed again only when a Chrome comes or goes: moving one takes the keys from it.
  const ports = list.map(c => c.port).join();
  if (ports !== placed) {
    placed = ports;
    main.style.setProperty('--n', list.length || 1);
    if (list.length) main.replaceChildren(...list.map(c => pane(c.port).el)); else main.innerHTML = '<p>No Chrome open.</p>';
  }
  for (const c of list) {
    const p = pane(c.port);
    if (p.tab && !c.tabs.some(t => t.id === p.tab)) show(p, null);
    if (!p.tab && c.tabs.length) show(p, c.tabs[c.tabs.length - 1].id);
    p.nav.replaceChildren(...c.tabs.map(t => { const b = document.createElement('button'); b.textContent = t.title || t.url; b.title = t.url; b.className = t.id === p.tab ? 'on' : ''; b.onclick = () => { show(p, t.id); p.live.focus(); }; return b; }), p.size);
    if (!c.tabs.length) p.nav.innerHTML = '<p>No page open.</p>';
  }
}
// A drag let go outside its pane still ends on the page, where it last was.
document.addEventListener('mouseup', (ev) => { for (const p of panes.values()) if (p.down && ev.target !== p.live) { p.send({ kind: 'mouse', type: 'mouseReleased', ...p.down, clickCount: 1 }); p.down = null; } });
document.onpaste =(ev) => { const p = [...panes.values()].find(q => q.live === document.activeElement), t = ev.clipboardData.getData('text'); if (p && t) p.send({ kind: 'text', text: t }); };
tabs(); setInterval(tabs, 2000);
</script></body></html>`;

// His phone's page for one job's tab: the page fills the width and two fingers zoom it; one finger is the mouse,
// a tap a click and a moved touch a drag (sent only once it moves, so a pinch that starts as a touch clicks
// nothing). Up and down scroll the page. A tap also opens the keyboard on the line, and each key goes to the page
// as it is typed (November 1: the line sent only on the keyboard's return, and its ⏎ sent Enter without the words).
const PHONE_PAGE = `<!doctype html><html><head><meta charset=utf-8><meta name=viewport content="width=device-width,initial-scale=1">
<title>Robot check</title>
<style>
body{margin:0;font:16px -apple-system,system-ui,sans-serif;background:#f4f4f2;color:#222;padding-bottom:64px}
[hidden]{display:none!important}
img{display:block;width:100%;touch-action:pinch-zoom;-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}
p{margin:24px 16px}
form{position:fixed;left:0;right:0;bottom:0;display:flex;gap:6px;padding:8px 8px calc(8px + env(safe-area-inset-bottom));background:#f4f4f2;border-top:1px solid #ccc}
input{flex:1;min-width:0;font:inherit;padding:8px;border:1px solid #bbb;border-radius:6px}
button{font:inherit;padding:8px 12px;border:1px solid #bbb;background:#fff;color:#222;border-radius:6px}
</style></head><body><p id=say>Waiting for the page</p><img id=live alt="" hidden>
<form id=bar><button type=button data-wheel=-400>&#9650;</button><button type=button data-wheel=400>&#9660;</button><input id=type placeholder="Type here" autocomplete=off autocapitalize=off autocorrect=off spellcheck=false><button type=button data-key=Backspace>&#9003;</button><button type=button data-key=Enter>&#9166;</button></form>
<script>
const live = document.getElementById('live'), say = document.getElementById('say'), field = document.getElementById('type');
const base = location.pathname, key = location.search;
let w = 0, h = 0, tab = null, src = null, start = null, last = null, pressed = false, moved = 0, queue = Promise.resolve();
const send = (e) => { queue = queue.then(() => fetch(base + '/input' + key, { method: 'POST', body: JSON.stringify(e) })).catch(() => {}); };
const at = (ev) => ({ x: ev.offsetX * w / live.clientWidth, y: ev.offsetY * h / live.clientHeight });
const mouse = (type, spot) => send({ kind: 'mouse', type: type, x: spot.x, y: spot.y, clickCount: 1 });
live.addEventListener('pointerdown', (ev) => { if (ev.isPrimary && w) { start = last = at(ev); pressed = false; } });
live.addEventListener('pointermove', (ev) => {
  if (!start || !ev.isPrimary) return;
  const spot = at(ev);
  if (!pressed) { if (Math.hypot(spot.x - start.x, spot.y - start.y) < 8 * w / live.clientWidth) return; mouse('mousePressed', start); pressed = true; }
  if (Date.now() - moved < 40) return;
  moved = Date.now(); last = spot;
  send({ kind: 'mouse', type: 'mouseMoved', x: spot.x, y: spot.y, buttons: 1 });
});
live.addEventListener('pointerup', (ev) => {
  if (!start || !ev.isPrimary) return;
  if (pressed) last = at(ev); else mouse('mousePressed', start);
  mouse('mouseReleased', pressed ? last : start);
  start = null;
});
// After the tap's own mousedown, which takes the focus off the line.
live.addEventListener('click', () => field.focus({ preventScroll: true }));
live.addEventListener('pointercancel', () => { if (start && pressed) mouse('mouseReleased', last); start = null; });
live.addEventListener('contextmenu', (ev) => ev.preventDefault());
document.querySelectorAll('[data-wheel]').forEach((b) => { b.onclick = () => { if (w) send({ kind: 'wheel', x: w / 2, y: h / 2, dx: 0, dy: Number(b.dataset.wheel) }); }; });
document.querySelectorAll('[data-key]').forEach((b) => { b.onclick = () => send({ kind: 'key', key: b.dataset.key, code: b.dataset.key }); });
// The line stays empty: the page shows what went.
field.addEventListener('beforeinput', (ev) => {
  ev.preventDefault();
  if (/^insert(Text|ReplacementText|FromPaste|CompositionText)$/.test(ev.inputType) && ev.data) send({ kind: 'text', text: ev.data });
  else if (ev.inputType === 'deleteContentBackward') send({ kind: 'key', key: 'Backspace', code: 'Backspace' });
});
field.addEventListener('keydown', (ev) => { if (ev.key === 'Backspace' && !field.value) { ev.preventDefault(); send({ kind: 'key', key: 'Backspace', code: 'Backspace' }); } });
document.getElementById('bar').onsubmit = (ev) => { ev.preventDefault(); send({ kind: 'key', key: 'Enter', code: 'Enter' }); };
function show(id) {
  if (src) src.close();
  tab = id; src = null;
  if (!id) return;
  src = new EventSource(base + '/frames' + key);
  src.onmessage = (m) => { const f = JSON.parse(m.data); w = f.w; h = f.h; live.src = 'data:image/jpeg;base64,' + f.img; };
}
async function look() {
  let s = null;
  try { s = await (await fetch(base + '/tab' + key, { cache: 'no-store' })).json(); } catch {}
  if (!s) return;
  if (s.tab !== tab) show(s.open ? s.tab : null);
  live.hidden = !(s.open && s.tab);
  say.hidden = !live.hidden;
  say.textContent = s.open ? 'Waiting for the page' : 'Done';
}
look(); setInterval(look, 2000);
</script></body></html>`;

// One DevTools connection per tab, shared by its frames and its input.
function connectTab(wsUrl) {
  const ws = new WebSocket(wsUrl);
  let id = 0;
  const waiting = new Map();
  const listeners = new Set();
  const open = new Promise((ok, bad) => { ws.onopen = ok; ws.onerror = bad; });
  ws.onmessage = (m) => {
    const msg = JSON.parse(m.data);
    if (msg.id && waiting.has(msg.id)) { waiting.get(msg.id)(msg.result); waiting.delete(msg.id); }
    else for (const f of listeners) f(msg);
  };
  return {
    ws, listeners,
    async send(method, params = {}) { await open; const n = ++id; ws.send(JSON.stringify({ id: n, method, params })); return new Promise(r => waiting.set(n, r)); },
  };
}

// The browsers a view shows: its own, and from the first slot's view every other slot's that is up.
export function viewCdps(port = CDP_PORT) {
  const others = port === SLOT_PORTS[0] ? SLOT_PORTS.slice(1) : [];
  return [port, ...others].map(p => `http://127.0.0.1:${p}`);
}

// The Chromes a view shows, and one DevTools connection per tab. A Chrome that doesn't answer has no tabs.
function browsers(all) {
  const conns = new Map();
  const listOf = async (c) => { try { return { port: Number(new URL(c).port), tabs: (await (await fetch(`${c}/json/list`, { signal: AbortSignal.timeout(1500) })).json()).filter(t => t.type === 'page') }; } catch { return null; } };
  const chromes = async () => (await Promise.all(all.map(listOf))).filter(Boolean);
  const conn = async (tab) => {
    if (conns.has(tab)) return conns.get(tab);
    const t = (await chromes()).flatMap(c => c.tabs).find(p => p.id === tab);
    if (!t) return null;
    const c = connectTab(t.webSocketDebuggerUrl);
    c.ws.onclose = () => conns.delete(tab);
    conns.set(tab, c);
    return c;
  };
  return { chromes, conn };
}

async function frames(c, req, res) {
  res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store' });
  const onFrame = (msg) => {
    if (msg.method !== 'Page.screencastFrame') return;
    const { data, metadata, sessionId } = msg.params;
    res.write(`data: ${JSON.stringify({ img: data, w: metadata.deviceWidth, h: metadata.deviceHeight })}\n\n`);
    c.send('Page.screencastFrameAck', { sessionId });
  };
  c.listeners.add(onFrame);
  await c.send('Page.startScreencast', { format: 'jpeg', quality: 70, maxWidth: 1600, maxHeight: 1600 });
  // A still page sends no screencast frame, so the first one is a screenshot.
  const [shot, size] = await Promise.all([c.send('Page.captureScreenshot', { format: 'jpeg', quality: 70 }), c.send('Page.getLayoutMetrics')]);
  if (shot?.data) res.write(`data: ${JSON.stringify({ img: shot.data, w: size.cssVisualViewport.clientWidth, h: size.cssVisualViewport.clientHeight })}\n\n`);
  req.on('close', () => { c.listeners.delete(onFrame); if (!c.listeners.size) c.send('Page.stopScreencast').catch(() => {}); });
}

async function input(c, req, res) {
  let body = '';
  for await (const chunk of req) body += chunk;
  const e = JSON.parse(body || '{}');
  if (e.kind === 'mouse') {
    const held = e.type === 'mousePressed' || (e.type === 'mouseMoved' && e.buttons === 1);
    await c.send('Input.dispatchMouseEvent', { type: e.type, x: e.x, y: e.y, button: e.type === 'mouseMoved' && !held ? 'none' : 'left', buttons: held ? 1 : 0, clickCount: e.clickCount || 0 });
  }
  else if (e.kind === 'wheel') await c.send('Input.dispatchMouseEvent', { type: 'mouseWheel', x: e.x, y: e.y, deltaX: e.dx, deltaY: e.dy });
  else if (e.kind === 'text') await c.send('Input.insertText', { text: String(e.text) });
  else if (e.kind === 'key' && KEYS[e.key]) {
    const k = { key: e.key, code: e.code, windowsVirtualKeyCode: KEYS[e.key], ...(e.key === 'Enter' ? { text: '\r' } : {}) };
    await c.send('Input.dispatchKeyEvent', { type: 'keyDown', ...k });
    await c.send('Input.dispatchKeyEvent', { type: 'keyUp', ...k });
  }
  res.writeHead(204).end();
}

// The Mac's own view answers this Mac's pages only: Host is 127.0.0.1 or localhost on its port (a rebound name
// sends its own), and an Origin, when there is one, is the same.
export function localRequest(req, port) {
  const own = [`127.0.0.1:${port}`, `localhost:${port}`];
  const origin = req.headers.origin;
  return own.includes(String(req.headers.host || '').toLowerCase()) && (origin === undefined || own.some(h => origin.toLowerCase() === `http://${h}`));
}

export function viewServer({ cdp = `http://127.0.0.1:${CDP_PORT}`, cdps = null } = {}) {
  const { chromes, conn } = browsers(cdps || (cdp === `http://127.0.0.1:${CDP_PORT}` ? viewCdps() : [cdp]));
  return createServer(async (req, res) => {
    if (!localRequest(req, req.socket.localPort)) return res.writeHead(403).end();
    const url = new URL(req.url, 'http://x');
    const tab = url.searchParams.get('tab');
    try {
      if (url.pathname === '/') return res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }).end(PAGE);
      if (url.pathname === '/tabs') return res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify((await chromes()).map(({ port, tabs }) => ({ port, tabs: tabs.map(({ id, title, url }) => ({ id, title, url })) }))));
      const c = tab && await conn(tab);
      if (!c) return res.writeHead(404).end('no such tab');
      if (url.pathname === '/frames') return await frames(c, req, res);
      if (url.pathname === '/input' && req.method === 'POST') return await input(c, req, res);
      res.writeHead(404).end();
    } catch (err) {
      if (!res.headersSent) res.writeHead(502).end(String(err.message || err));
    }
  });
}

// His phone's view of one job: /job/<num>?k=<its key> is the page; /tab, /frames and /input under it reach the
// job's own tab (run.tabId) and nothing else, and only while its robot check is his (lib/apply/phone.mjs). A wrong
// key gets a bare 404, as if nothing were there.
export function phoneServer({ cdps = viewCdps(SLOT_PORTS[0]), root = ROOT } = {}) {
  const { chromes, conn } = browsers(cdps);
  const tabOf = async (run) => (run.tabId && (await chromes()).some(c => c.tabs.some(t => t.id === run.tabId)) ? run.tabId : null);
  return createServer(async (req, res) => {
    // Only this Mac or the home network: anything else gets the same bare 404 as a wrong key.
    if (!isPrivatePeer(req.socket.remoteAddress)) return res.writeHead(404).end();
    const url = new URL(req.url, 'http://x');
    const [, num, part = ''] = url.pathname.match(/^\/job\/(\d+)(?:\/(tab|frames|input))?$/) || [];
    try {
      if (!num || !keyFits(num, url.searchParams.get('k'), root)) return res.writeHead(404).end();
      if (!part) return res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }).end(PHONE_PAGE);
      const run = readJob(num, root);
      const open = phoneOpen(run);
      const tab = open ? await tabOf(run) : null;
      if (part === 'tab') return res.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify({ open, tab }));
      const c = tab && await conn(tab);
      if (!c) return res.writeHead(404).end('no page');
      if (part === 'frames') return await frames(c, req, res);
      if (part === 'input' && req.method === 'POST') return await input(c, req, res);
      res.writeHead(404).end();
    } catch (err) {
      if (!res.headersSent) res.writeHead(502).end(String(err.message || err));
    }
  });
}

if (isMainModule(import.meta.url)) {
  // The legacy apply-browser viewer (and its Wi-Fi phone listener) never starts in packets-only mode.
  try { assertApplicationAutomation(ROOT); } catch (error) { console.error(error.message); process.exit(2); }
  const server = viewServer();
  // Another one already serves the port: that one stays.
  server.on('error', () => process.exit(0));
  server.listen(VIEW_PORT, '127.0.0.1');
  // The first slot's view also serves his phone, on the home network's address only (the key guards it); none
  // when the Mac has no such address.
  const lan = lanAddress();
  if (CDP_PORT === SLOT_PORTS[0] && lan) phoneServer().on('error', () => {}).listen(PHONE_PORT, lan);
  // It goes when its browsers go.
  const watched = viewCdps();
  let misses = 0;
  setInterval(async () => {
    const up = await Promise.all(watched.map(c => fetch(`${c}/json/version`, { signal: AbortSignal.timeout(2000) }).then(() => true, () => false)));
    misses = up.includes(true) ? 0 : misses + 1;
    if (misses >= 3) process.exit(0);
  }, 10000);
}
