// The small shared helpers, pinned to what their own comments promise: the local day, the ASCII fold,
// the posting URL key and the role match. Each was reached only through other suites before.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { NODE, ROOT } from './helpers.mjs';
import { asciiFold } from '../lib/shared/ascii-fold.mjs';
import { normalizeUrl } from '../lib/hunt/url-key.mjs';
import { roleFuzzyMatch } from '../lib/hunt/role-matcher.mjs';

const dayIn = (tz, iso) =>
  execFileSync(NODE, ['--input-type=module', '-e',
    `const { localToday } = await import('./lib/shared/local-today.mjs'); process.stdout.write(localToday(new Date('${iso}')));`],
  { cwd: ROOT, env: { ...process.env, TZ: tz } }).toString();

test('localToday is the day where they are, not the UTC day', () => {
  // 9 PM in Ohio is already tomorrow in UTC.
  assert.equal(dayIn('America/New_York', '2026-11-04T02:00:00Z'), '2026-11-03');
  // 5 AM in Tokyo is still yesterday in UTC.
  assert.equal(dayIn('Asia/Tokyo', '2026-11-03T20:00:00Z'), '2026-11-04');
});

test('asciiFold folds accents and stroked letters to their ASCII base', () => {
  assert.equal(asciiFold('Telefónica'), 'telefonica');
  assert.equal(asciiFold('Société Générale'), 'societe generale');
  assert.equal(asciiFold('Işık'), 'isik');
  assert.equal(asciiFold('Ørsted'), 'orsted');
  assert.equal(asciiFold('Smith&Jones'), 'smith jones');
  assert.equal(asciiFold('Smith&Jones', { punctuation: 'delete' }), 'smithjones');
  // Nothing Latin, or nothing at all, folds to no key.
  assert.equal(asciiFold('Яндекс'), '');
  assert.equal(asciiFold(null), '');
});

test('normalizeUrl keys one posting however its URL is written, and never keys a non-URL', () => {
  assert.equal(
    normalizeUrl('http://Boards.Greenhouse.io/acme/jobs/1/?utm_source=x&gh_src=y#apply'),
    'https://boards.greenhouse.io/acme/jobs/1');
  assert.equal(normalizeUrl('https://x.com/jobs?b=2&a=1'), 'https://x.com/jobs?a=1&b=2');
  assert.equal(normalizeUrl('https://x.com/'), 'https://x.com/');
  for (const raw of ['N/A', 'local:jds/x', 'ftp://x.com/y', 42, '', undefined]) assert.equal(normalizeUrl(raw), '');
});

test('roleFuzzyMatch keeps reposts together and sibling roles apart', () => {
  assert.equal(roleFuzzyMatch('Member of Technical Staff', 'member of technical staff'), true);
  assert.equal(roleFuzzyMatch('Senior Software Engineer, Payments Platform', 'Senior Software Engineer - Payments Platform'), true);
  assert.equal(roleFuzzyMatch('Senior Software Engineer', 'Principal Software Engineer'), false);
  assert.equal(roleFuzzyMatch('Full Stack Engineer, Foundation', 'Full Stack Engineer, Guarded Releases'), false);
  assert.equal(roleFuzzyMatch('Associate Product Manager, Payments', 'Product Manager, Payments'), false);
});
