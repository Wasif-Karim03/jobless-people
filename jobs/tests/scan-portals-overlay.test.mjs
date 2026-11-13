// tests/scan-portals-overlay.test.mjs — config/portals.local.yml over config/portals.yml (lib/scan/portals.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadPortals, mergeOverlay } from '../lib/scan/portals.mjs';

function root(base, over) {
  const r = mkdtempSync(join(tmpdir(), 'portals-'));
  mkdirSync(join(r, 'config'));
  writeFileSync(join(r, 'config', 'portals.yml'), base);
  if (over != null) writeFileSync(join(r, 'config', 'portals.local.yml'), over);
  return r;
}
const BASE = 'title_filter:\n  positive: [Analyst]\nlocation_filter: [Remote]\ntracked_companies:\n  - name: Acme\n';

test('mergeOverlay: maps merge, lists and scalars replace', () => {
  assert.deepEqual(mergeOverlay({ a: { b: 1, c: [1, 2] }, d: 1 }, { a: { c: [3] }, e: 2 }), { a: { b: 1, c: [3] }, d: 1, e: 2 });
});

test('loadPortals: no overlay is portals.yml as is', () => {
  const r = root(BASE);
  try {
    assert.deepEqual(loadPortals(r), { title_filter: { positive: ['Analyst'] }, location_filter: ['Remote'], tracked_companies: [{ name: 'Acme' }] });
  } finally { rmSync(r, { recursive: true, force: true }); }
});

test('loadPortals: the overlay\'s location_filter replaces the shared one', () => {
  const r = root(BASE, 'location_filter: [Denver, Remote]\n');
  try {
    const p = loadPortals(r);
    assert.deepEqual(p.location_filter, ['Denver', 'Remote']);
    assert.deepEqual(p.title_filter, { positive: ['Analyst'] });
  } finally { rmSync(r, { recursive: true, force: true }); }
});

test('loadPortals: a broken overlay is named in the error', () => {
  const r = root(BASE, 'location_filter: [Denver\n  bad: : :\n');
  try {
    assert.throws(() => loadPortals(r), (e) => e.message.startsWith(join(r, 'config', 'portals.local.yml')));
  } finally { rmSync(r, { recursive: true, force: true }); }
});
