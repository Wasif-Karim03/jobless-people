#!/usr/bin/env node
// Runs every tests/**/*.test.mjs with node:test, each file in its own process with its own empty root
// (JOB_SEARCH_ROOT in a fresh temp folder), so no test can touch real data.
//
//   node tests/run.mjs                 all of them
//   node tests/run.mjs --only <text>   the files whose path contains <text>; none matching is a failure

import { spawn } from 'child_process';
import { mkdtempSync, readdirSync, rmSync, statSync } from 'fs';
import { tmpdir, availableParallelism } from 'os';
import { dirname, join, relative } from 'path';
import { fileURLToPath } from 'url';

const HERE = dirname(fileURLToPath(import.meta.url));
const args = process.argv.slice(2);
const at = args.indexOf('--only');
const only = at >= 0 ? args[at + 1] : null;
if (at >= 0 && !only) { console.error('--only needs a text'); process.exit(1); }

function find(dir) {
  return readdirSync(dir).flatMap(name => {
    const path = join(dir, name);
    if (name === 'fixtures' || name === 'node_modules') return [];
    return statSync(path).isDirectory() ? find(path) : name.endsWith('.test.mjs') ? [path] : [];
  });
}

const files = find(HERE).filter(f => !only || relative(HERE, f).includes(only)).sort();
if (!files.length) { console.error(`no test file matches${only ? ` "${only}"` : ''}`); process.exit(1); }

function runFile(file) {
  const root = mkdtempSync(join(tmpdir(), 'job-search-test-'));
  return new Promise(done => {
    const child = spawn(process.execPath, ['--test', '--test-reporter=tap', file], { cwd: join(HERE, '..'), env: { ...process.env, JOB_SEARCH_ROOT: join(root, 'root') } });
    let out = '';
    child.stdout.on('data', d => { out += d; });
    child.stderr.on('data', d => { out += d; });
    child.on('close', code => {
      rmSync(root, { recursive: true, force: true });
      const count = (what) => Number(out.match(new RegExp(`^# ${what} (\\d+)`, 'm'))?.[1] || 0);
      done({ file, code, out, pass: count('pass'), fail: count('fail') });
    });
  });
}

// Each file's line prints as it ends, and a file running over a minute is named every 30 s, so a hang names itself.
let pass = 0;
const failed = [];
const running = new Map();
const report = (r) => {
  pass += r.pass;
  if (r.code !== 0) failed.push(relative(HERE, r.file));
  console.log(`${r.code === 0 ? '✅' : '❌'} ${relative(HERE, r.file)}  ${r.pass} passed${r.fail ? `, ${r.fail} failed` : ''}`);
  if (r.code !== 0) console.log(r.out.split('\n').filter(l => /^\s*(not ok|#|error|expected|actual|\s+at |\s+\w+Error)/.test(l) || /assert|Error/.test(l)).slice(0, 60).join('\n'));
  return r;
};
const slow = setInterval(() => {
  for (const [file, since] of running) {
    const s = Math.round((Date.now() - since) / 1000);
    if (s >= 60) console.log(`… ${relative(HERE, file)} still running after ${s} s`);
  }
}, 30000);

let fail = 0;
const queue = [...files];
await Promise.all(Array.from({ length: Math.min(4, availableParallelism()) }, async () => {
  while (queue.length) {
    const file = queue.shift();
    running.set(file, Date.now());
    const r = report(await runFile(file));
    running.delete(file);
    fail += r.fail + (r.code !== 0 && r.fail === 0 ? 1 : 0);
  }
}));
clearInterval(slow);

if (failed.length) console.log(`\nfailed: ${failed.sort().join(', ')}`);
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
