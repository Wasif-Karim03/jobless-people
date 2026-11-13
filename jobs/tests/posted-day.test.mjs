// tests/posted-day.test.mjs — a posting's day is the day it was here (S46).
//
// An instant becomes its local day; a bare day (stored as UTC midnight) stays
// that day. The --posted-after / --posted-before filter compares the same day.
process.env.TZ = 'America/New_York';

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const { postedDay } = await import(pathToFileURL(join(ROOT, 'lib/shared/local-today.mjs')).href);
const { buildPostedDateFilter, resolveEarlyStopMs } = await import(pathToFileURL(join(ROOT, 'scripts/scan/scan.mjs')).href);

test('an evening posting in Ohio is that day, not the next', () => {
  assert.equal(postedDay(Date.parse('2026-11-05T21:30:00-05:00')), '2026-11-05');
});

test('a bare day stays that day', () => {
  assert.equal(postedDay(Date.parse('2026-05-14')), '2026-05-14');
  assert.equal(postedDay(Date.parse('2026-05-14T00:00:00Z')), '2026-05-14');
});

test('no date gives an empty day', () => {
  for (const v of [undefined, null, NaN, 0, -1, '2026-05-14']) assert.equal(postedDay(v), '');
});

test('the posted-date bounds compare the local day', () => {
  const keep = buildPostedDateFilter('2026-11-05', '2026-11-05');
  assert.equal(keep(Date.parse('2026-11-05T21:30:00-05:00')), true, 'evening of the 5th');
  assert.equal(keep(Date.parse('2026-11-05')), true, 'bare day');
  assert.equal(keep(Date.parse('2026-11-04T21:30:00-05:00')), false, 'evening of the 4th');
  assert.equal(keep(Date.parse('2026-11-06')), false);
  assert.equal(keep(undefined), true, 'undated always passes');
  assert.equal(buildPostedDateFilter(null, null)(1), true);
});

test('the early-stop floor never cuts a posting the filter keeps', () => {
  const floor = resolveEarlyStopMs('2026-11-05', null);
  assert.ok(floor <= Date.parse('2026-11-05T00:30:00+05:00'));
});
