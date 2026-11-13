// tests/profile.test.mjs — the person's profile as every reader gets it (lib/profile.mjs), and the readers that
// take their words from it rather than from the code: the home bonus (lib/view/odds.mjs), the LinkedIn scan's defaults.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readProfile } from '../lib/profile.mjs';
import { oddsRank } from '../lib/view/odds.mjs';
import { profileDefaults } from '../scripts/scan/linkedin-guest-scan.mjs';

test('readProfile: no profile is an empty one', () => {
  assert.deepEqual(readProfile(mkdtempSync(join(tmpdir(), 'profile-'))), {});
});

test('readProfile: the profile as parsed', () => {
  const root = mkdtempSync(join(tmpdir(), 'profile-'));
  mkdirSync(join(root, 'config'));
  writeFileSync(join(root, 'config', 'profile.yml'), 'candidate:\n  full_name: "Alex Moreno"\n  school_short: Elmridge\nlocation:\n  home_words: [CO, Colorado]\n');
  assert.deepEqual(readProfile(root), { candidate: { full_name: 'Alex Moreno', school_short: 'Elmridge' }, location: { home_words: ['CO', 'Colorado'] } });
});

test('oddsRank: the home bonus comes from the home words, none without them', () => {
  assert.equal(oddsRank({ score: '4.0', location: 'Denver, CO' }, ['CO', 'Colorado']), 4.1);
  assert.equal(oddsRank({ score: '4.0', location: 'Denver, CO' }, []), 4.0);
  assert.equal(oddsRank({ score: '4.0', location: 'Denver, CO' }), 4.0);
});

test('LinkedIn scan defaults: scan.queries and scan.locations[0], else generic titles and the whole country', () => {
  const own = profileDefaults({ scan: { queries: ['Data Analyst'], locations: ['Denver, Colorado, United States', 'Remote'] } });
  assert.deepEqual(own, { keywords: ['Data Analyst'], location: 'Denver, Colorado, United States' });
  const none = profileDefaults({});
  assert.equal(none.location, 'United States');
  assert.ok(none.keywords.length > 0 && none.keywords.includes('Data Analyst'));
});
