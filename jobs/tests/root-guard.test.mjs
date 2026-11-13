// Every data path comes from lib/root.mjs: no other file builds one from its own location, which would
// write into the checkout whatever JOB_SEARCH_ROOT says.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const REPO = join(dirname(fileURLToPath(import.meta.url)), '..');

function code(dir) {
  let names = [];
  try { names = readdirSync(dir); } catch { return []; }
  return names.flatMap(name => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? code(p) : name.endsWith('.mjs') ? [p] : [];
  });
}

test('no entry point builds a data path from import.meta.url', () => {
  const hits = [];
  for (const file of ['bin', 'lib', 'scripts'].flatMap(d => code(join(REPO, d)))) {
    if (relative(REPO, file) === 'lib/root.mjs') continue;
    readFileSync(file, 'utf8').split('\n').forEach((line, i) => {
      if (/import\.meta\.url/.test(line) && /data/.test(line)) hits.push(`${relative(REPO, file)}:${i + 1}`);
    });
  }
  assert.deepEqual(hits, []);
});
