// For the suites carried from career-ops in its pass/fail style: each pass or fail is one node:test
// case, so they run and count under tests/run.mjs like the rest.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { rmSync as _rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..'); // the checkout (scripts live here)
export const NODE = process.execPath;
export const rmSync = (target, opts = {}) => _rmSync(target, { maxRetries: 10, retryDelay: 100, ...opts });

export function pass(msg) { test(msg, () => {}); }
export function fail(msg) { test(msg, () => assert.fail(msg)); }
export function warn(msg) { test(`warning: ${msg}`, { skip: msg }, () => {}); }

// Runs fn with console.error captured: { result, errors }.
export async function captureConsoleErrors(fn) {
  const errors = [];
  const original = console.error;
  console.error = (msg) => errors.push(msg);
  try { return { result: await fn(), errors }; } finally { console.error = original; }
}

// A command run from the checkout: its trimmed stdout, or null when it fails (formatRunFailure() then
// says why).
let lastFailure = null;
export function run(cmd, args = [], opts = {}) {
  lastFailure = null;
  try {
    return execFileSync(cmd === 'node' ? NODE : cmd, args, { cwd: ROOT, encoding: 'utf-8', timeout: 30000, ...opts }).trim();
  } catch (e) {
    lastFailure = { status: e.status, stdout: String(e.stdout ?? ''), stderr: String(e.stderr ?? e.message ?? '') };
    return null;
  }
}

export const lastRunFailure = () => lastFailure;

export function formatRunFailure(maxChars = 2000) {
  if (!lastFailure) return '';
  const clip = (t) => (t.length <= maxChars ? t : `${t.slice(0, maxChars)}…`);
  return ` (exit ${lastFailure.status}): ${clip(lastFailure.stderr.trim() || lastFailure.stdout.trim())}`;
}

// A git environment nothing ambient can reach into: the config files are pinned to one file, the runtime
// config channels (GIT_CONFIG_COUNT, GIT_CONFIG_PARAMETERS, GIT_CONFIG) are closed.
export function hermeticGitEnv(gitConfigPath, base = process.env) {
  const env = { ...base, GIT_CONFIG_COUNT: '0', GIT_CONFIG_GLOBAL: gitConfigPath, GIT_CONFIG_SYSTEM: gitConfigPath };
  delete env.GIT_CONFIG_PARAMETERS;
  delete env.GIT_CONFIG;
  return env;
}
