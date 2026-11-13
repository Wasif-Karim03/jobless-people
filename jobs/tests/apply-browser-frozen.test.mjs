// tests/apply-browser-frozen.test.mjs — a tab whose renderer hangs blocks every attach to the
// apply Chrome (2026-10-22: ten account tabs). Its own headless Chromium on a spare port.

import { pass, fail } from './helpers.mjs';
import assert from 'node:assert';
import { existsSync, mkdtempSync, rmSync } from 'fs';
import { tmpdir } from 'os';
import { join } from 'path';
import { spawn } from 'child_process';
import { chromium } from 'playwright';
import { frozenTabs, closeFrozenTabs } from '../lib/apply/browser.mjs';

const PORT = 9471;
const BASE = `http://127.0.0.1:${PORT}`;
const pause = (ms) => new Promise(r => setTimeout(r, ms));

if (!existsSync(chromium.executablePath())) {
  pass('browser frozen tabs: skipped, Chromium is not installed');
} else {
  const dir = mkdtempSync(join(tmpdir(), 'frozen-'));
  const child = spawn(chromium.executablePath(), ['--headless=new', `--remote-debugging-port=${PORT}`, `--user-data-dir=${dir}`, '--site-per-process', 'about:blank'], { stdio: 'ignore' });
  try {
    for (let i = 0; i < 40 && !(await fetch(`${BASE}/json/version`).then(r => r.ok).catch(() => false)); i++) await pause(250);
    const open = (html) => fetch(`${BASE}/json/new?${encodeURIComponent(`data:text/html,${html}`)}`, { method: 'PUT' }).then(r => r.json());
    await open('<h1>Fine</h1>');
    const stuck = await open('<h1>Stuck</h1><script>setTimeout(() => { for (;;) {} }, 300)</script>');
    await pause(1500);
    try {
      const frozen = await frozenTabs(PORT, 3000);
      assert.deepEqual(frozen.map(t => t.id), [stuck.id], 'only the hung tab');
      const closed = await closeFrozenTabs(PORT);
      assert.equal(closed.length, 1);
      const left = (await (await fetch(`${BASE}/json/list`)).json()).filter(t => t.type === 'page');
      assert.ok(!left.some(t => t.id === stuck.id), 'the hung tab is gone');
      assert.ok(left.some(t => t.url.includes('Fine')), 'the live tab stays');
      const browser = await chromium.connectOverCDP(BASE, { timeout: 15000 });
      await browser.close();
      pass('browser frozen tabs: a hung tab is found and closed, the live one stays, and the attach works');
    } catch (e) {
      fail(`browser frozen tabs — ${String(e.message).split('\n')[0]}`);
    }
  } finally {
    // Chromium may still flush its profile after SIGTERM. Observe process exit before deleting
    // that profile, then tolerate bounded descendant-write races on macOS.
    const exited = new Promise(resolve => child.once('close', resolve));
    child.kill();
    await Promise.race([exited, pause(5000)]);
    if (child.exitCode === null && child.signalCode === null) {
      child.kill('SIGKILL');
      await Promise.race([exited, pause(2000)]);
    }
    rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
}
