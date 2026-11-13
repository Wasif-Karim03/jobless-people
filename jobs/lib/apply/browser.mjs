// The apply tool's browser: one Google Chrome with its own profile (.apply-profile/, gitignored)
// and a DevTools port, so every CLI call attaches to the same browser; sessions persist between runs.
// A second and third Chrome (APPLY_CDP_PORT 9335, 9337; profiles .apply-profile-<port>/) let the
// companion run pieces side by side (October 30); each has its own sign-ins.
// It runs headless, so it never takes his screen (October 27: a window came to the front over his
// work). What only he can do (a robot check, his own sign-in) he does in the live view,
// scripts/apply/view.mjs on VIEW_PORT, started beside it. APPLY_CHROME_WINDOW=1 gives a window instead.

import { spawn } from 'child_process';
import { existsSync, mkdirSync, readFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';
import { chromium } from 'playwright';
import { assertApplicationAutomation } from '../shared/workflow-policy.mjs';
import { ROOT } from './jobs.mjs';

export const CDP_PORT = Number(process.env.APPLY_CDP_PORT || 9333);
export const VIEW_PORT = Number(process.env.APPLY_VIEW_PORT || 9334);
export const SLOT_PORTS = [9333, 9335, 9337]; // the companion's browser slots: CDP here, the live view one above each
export const PROFILE_DIR = process.env.APPLY_PROFILE_DIR || join(ROOT, CDP_PORT === 9333 ? '.apply-profile' : `.apply-profile-${CDP_PORT}`);
const CHROME_BIN = process.env.APPLY_CHROME_BIN || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const HEADLESS = process.env.APPLY_CHROME_WINDOW !== '1';

// Headless Chrome names itself HeadlessChrome in its user agent, which some bot walls block by
// name; it goes out as the Chrome it is (its client hints already say Google Chrome).
export function chromeUserAgent(bin = CHROME_BIN) {
  try {
    const plist = readFileSync(join(dirname(dirname(bin)), 'Info.plist'), 'utf8');
    const major = plist.match(/<key>CFBundleShortVersionString<\/key>\s*<string>(\d+)\./)?.[1];
    return major ? `Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/${major}.0.0.0 Safari/537.36` : null;
  } catch {
    return null;
  }
}

async function cdpUp() {
  try {
    const res = await fetch(`http://127.0.0.1:${CDP_PORT}/json/version`, { signal: AbortSignal.timeout(1500) });
    return res.ok;
  } catch {
    return false;
  }
}

// The live view, unless one already answers on its port; from another slot, the first slot's view too,
// the one that shows every Chrome (October 30: three agents ran and his view showed one).
async function ensureView() {
  if (!HEADLESS) return;
  const first = SLOT_PORTS[0];
  const views = [[CDP_PORT, VIEW_PORT], ...(SLOT_PORTS.includes(CDP_PORT) && CDP_PORT !== first ? [[first, first + 1]] : [])];
  for (const [cdp, view] of views) {
    try { await fetch(`http://127.0.0.1:${view}/tabs`, { signal: AbortSignal.timeout(1000) }); continue; } catch { /* not running */ }
    const env = { ...process.env, APPLY_CDP_PORT: String(cdp), APPLY_VIEW_PORT: String(view) };
    spawn(process.execPath, [fileURLToPath(new URL('../../scripts/apply/view.mjs', import.meta.url))], { detached: true, stdio: 'ignore', env }).unref();
  }
}

export async function ensureBrowser() {
  assertApplicationAutomation(ROOT);
  if (await cdpUp()) { await ensureView(); return { started: false }; }
  if (!existsSync(CHROME_BIN)) throw new Error(`Chrome not found at ${CHROME_BIN} (set APPLY_CHROME_BIN)`);
  mkdirSync(PROFILE_DIR, { recursive: true });
  const child = spawn(CHROME_BIN, [
    ...(HEADLESS ? ['--headless=new'] : []),
    ...(HEADLESS && chromeUserAgent() ? [`--user-agent=${chromeUserAgent()}`] : []),
    `--remote-debugging-port=${CDP_PORT}`,
    `--user-data-dir=${PROFILE_DIR}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--window-size=1280,1000',
    'about:blank',
  ], { detached: true, stdio: 'ignore' });
  child.unref();
  // A cold start (first run of the day, a big profile) took over 10 s on October 27; wait up to 30 s.
  for (let i = 0; i < 120; i++) {
    await new Promise(r => setTimeout(r, 250));
    if (await cdpUp()) { await ensureView(); return { started: true }; }
  }
  throw new Error(`Chrome did not open DevTools port ${CDP_PORT} in 30 s. If this ran inside the sandbox, retry unsandboxed.`);
}

export async function connect() {
  await ensureBrowser();
  const url = `http://127.0.0.1:${CDP_PORT}`;
  let browser;
  try {
    browser = await chromium.connectOverCDP(url, { timeout: 60000 });
  } catch (err) {
    if (!/timeout/i.test(err.message)) throw err;
    const closed = await closeFrozenTabs();
    if (!closed.length) throw err;
    console.error(`apply: closed ${closed.length} frozen tab(s) that blocked the browser: ${closed.map(u => u.slice(0, 80)).join(' | ')}`);
    browser = await chromium.connectOverCDP(url, { timeout: 60000 });
  }
  const context = browser.contexts()[0];
  return { browser, context };
}

// Tabs whose page never answers: a hung renderer. The attach waits on every tab, so one of
// these blocks every later call (2026-10-22: ten account tabs). Unsure answers count as alive.
export async function frozenTabs(port = CDP_PORT, ms = 8000) {
  const list = await (await fetch(`http://127.0.0.1:${port}/json/list`, { signal: AbortSignal.timeout(10000) })).json();
  const answers = (t) => new Promise((resolve) => {
    const ws = new WebSocket(t.webSocketDebuggerUrl);
    const end = (ok) => { clearTimeout(timer); try { ws.close(); } catch { /* gone */ } resolve(ok); };
    const timer = setTimeout(() => end(false), ms);
    ws.onopen = () => ws.send(JSON.stringify({ id: 1, method: 'Runtime.evaluate', params: { expression: '1' } }));
    ws.onmessage = () => end(true);
    ws.onerror = () => end(true);
  });
  const pages = list.filter(t => t.type === 'page' && t.webSocketDebuggerUrl);
  const frozen = [];
  for (let i = 0; i < pages.length; i += 10) {
    const batch = pages.slice(i, i + 10);
    const ok = await Promise.all(batch.map(answers));
    batch.forEach((t, j) => { if (!ok[j]) frozen.push(t); });
  }
  return frozen;
}

// Close the frozen tabs. A busy renderer never runs its unload, so the close waits on it;
// Page.crash runs off the page's main thread and ends it. Returns the closed tabs' URLs.
export async function closeFrozenTabs(port = CDP_PORT) {
  const base = `http://127.0.0.1:${port}`;
  const frozen = await frozenTabs(port);
  const close = (t) => fetch(`${base}/json/close/${t.id}`, { signal: AbortSignal.timeout(10000) }).catch(() => {});
  for (const t of frozen) await close(t);
  await new Promise(r => setTimeout(r, 3000));
  const open = new Set((await (await fetch(`${base}/json/list`)).json()).map(t => t.id));
  for (const t of frozen.filter(t => open.has(t.id))) {
    await new Promise((resolve) => {
      const ws = new WebSocket(t.webSocketDebuggerUrl);
      const timer = setTimeout(resolve, 3000);
      ws.onopen = () => ws.send(JSON.stringify({ id: 1, method: 'Page.crash' }));
      ws.onclose = ws.onerror = () => { clearTimeout(timer); resolve(); };
    });
    await close(t);
  }
  return frozen.map(t => t.url);
}

// Detach without closing the window: the user keeps the tab.
export async function disconnect(browser) {
  try { await browser.close(); } catch { /* connectOverCDP close only drops the connection */ }
}

// A tab's own id (its DevTools target id): it stays the same while the tab moves from site to site.
export async function targetId(context, page) {
  const session = await context.newCDPSession(page).catch(() => null);
  if (!session) return null;
  try { return (await session.send('Target.getTargetInfo')).targetInfo?.targetId || null; }
  catch { return null; }
  finally { await session.detach().catch(() => {}); }
}
