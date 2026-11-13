// tests/verify-cv-facts-example.test.mjs — a root with no config/cv-facts.json reads the tracked example,
// and says so in one line.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { ROOT } from './helpers.mjs';

test('verify-cv-facts: no config/cv-facts.json falls back to the example with one warning line', () => {
  const dir = mkdtempSync(join(tmpdir(), 'cv-facts-'));
  try {
    const root = join(dir, 'root');
    mkdirSync(root);
    writeFileSync(join(root, 'cv.md'), '# CV\n\n- Built a tool\n');
    writeFileSync(join(dir, 'doc.html'), '<p>Built a tool</p>\n');
    const r = spawnSync(process.execPath, [join(ROOT, 'scripts/cv/verify-cv-facts.mjs'), join(dir, 'doc.html')], {
      encoding: 'utf8', env: { ...process.env, JOB_SEARCH_ROOT: root },
    });
    assert.equal(r.status, 0, r.stderr);
    const warns = r.stderr.split('\n').filter(l => l.includes('cv-facts.example.json'));
    assert.equal(warns.length, 1, r.stderr);
    assert.match(warns[0], /no .*config\/cv-facts\.json; using /);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});
