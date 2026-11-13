// What counts as sent after Submit (lib/apply/sites.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { appliedToday } from '../lib/apply/sites.mjs';

test('a profile listing the application as applied today is a confirmation; another day is not', () => {
  const now = new Date(2026, 9, 29, 0, 19);
  assert.equal(appliedToday('My Applications Software Engineer New York Applied on 10/29/2026 Not Reviewed', now), true);
  assert.equal(appliedToday('Applied on 10/9/2026', now), false);
  assert.equal(appliedToday('Applied on 10/28/2026', now), false);
  assert.equal(appliedToday('Applied on 1/5/2027', new Date(2027, 0, 5)), true);
  assert.equal(appliedToday('', now), false);
});
