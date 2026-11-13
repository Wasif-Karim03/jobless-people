// The scan's dedupe is the store: a posting in data/jobs/, data/archive/ or the memory is skipped,
// by its URL, its apply link, or its company and role. data/scan/history.tsv is the scanner's own log
// and dedupes nothing. New postings go to data/scan/found.tsv, which never holds a known one.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { NODE, ROOT } from './helpers.mjs';
import { addJob } from './fixtures/jobs-env.mjs';
import { appendMemory } from '../lib/store/memory.mjs';
import { withStore } from '../lib/store/write.mjs';
import { companyRoleDedupKey, loadSeenCompanyRoles, loadSeenUrls, normalizeUrlForDedup, readFound } from '../scripts/scan/scan.mjs';

const BOARD = 'https://boards.example.com/fixture';
const PORTALS = `title_filter:
  positive:
    - "Strategic Finance"
tracked_companies:
  - name: Fixture Defense
    careers_url: ${BOARD}
    parser:
      command: node
      script: tests/fixtures/three-city-board.mjs
`;

function makeRoot() {
  const root = mkdtempSync(join(tmpdir(), 'scan-dedup-'));
  mkdirSync(join(root, 'config'), { recursive: true });
  writeFileSync(join(root, 'config', 'portals.yml'), PORTALS);
  return root;
}

const scan = (root) => execFileSync(NODE, [join(ROOT, 'scripts/scan/scan.mjs')], {
  cwd: root, env: { ...process.env, JOB_SEARCH_ROOT: root }, encoding: 'utf-8', stdio: ['ignore', 'pipe', 'pipe'],
});
const count = (out, label) => Number((out.match(new RegExp(`${label}:\\s+(\\d+)`)) || [])[1]);
const foundUrls = (root) => readFound(join(root, 'data', 'scan', 'found.tsv')).map(r => r.url);
const forget = (root, line) => withStore(root, () => appendMemory(root, { outcome: 'scored-low', date: '2026-10-01', num: null, old: null, applyKey: null, ...line }));

test('the seen URLs are the jobs, the archive and the memory, posting and apply link alike', () => {
  const root = makeRoot();
  try {
    assert.equal(loadSeenUrls({}, { root }).seen.size, 0);
    addJob(root, { company: 'Acme', role: 'Analyst', url: 'https://boards.greenhouse.io/acme/jobs/1?utm_source=x', applyUrl: 'https://acme.wd1.myworkdayjobs.com/en-US/Careers/job/A_R1/apply' });
    const gone = addJob(root, { company: 'Beta', role: 'Engineer', url: 'https://jobs.lever.co/beta/2' });
    mkdirSync(join(root, 'data', 'archive'), { recursive: true });
    renameSync(join(root, 'data', 'jobs', String(gone)), join(root, 'data', 'archive', String(gone)));
    forget(root, { url: 'https://jobs.ashbyhq.com/gamma/3', company: 'Gamma', role: 'PM' });
    const { seen, recheckEligible } = loadSeenUrls({}, { root });
    for (const url of ['https://boards.greenhouse.io/acme/jobs/1', 'https://acme.wd1.myworkdayjobs.com/Careers/job/A_R1', 'https://jobs.lever.co/beta/2', 'https://jobs.ashbyhq.com/gamma/3']) {
      assert.ok(seen.has(normalizeUrlForDedup(url)), url);
    }
    assert.equal(recheckEligible, 0);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('the seen company and role keys come from the same three places', () => {
  const root = makeRoot();
  try {
    addJob(root, { company: 'Acme Corp', role: 'Staff Engineer', url: 'https://x.example.com/1' });
    forget(root, { url: 'https://x.example.com/2', company: 'Gamma', role: 'AI PM' });
    const keys = loadSeenCompanyRoles(root);
    assert.ok(keys.has(companyRoleDedupKey('Acme Corp', 'Staff Engineer')));
    assert.ok(keys.has(companyRoleDedupKey('Gamma', 'AI PM')));
    assert.equal(keys.size, 2);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('a scan writes under its root only: found.tsv gets one of three city variants, the history logs it', () => {
  const root = makeRoot();
  const checkout = ['found.tsv', 'history.tsv'].map(f => join(ROOT, 'data', 'scan', f));
  const before = checkout.map(f => (existsSync(f) ? readFileSync(f, 'utf8') : null));
  try {
    const out = scan(root);
    assert.equal(count(out, 'New offers added'), 1);
    assert.equal(count(out, 'Duplicates'), 2, 'the other two cities share its company and role');
    assert.deepEqual(foundUrls(root), [`${BOARD}/1001`]);
    assert.match(readFileSync(join(root, 'data', 'scan', 'history.tsv'), 'utf8'), /fixture\/1001\t/);
    assert.deepEqual(checkout.map(f => (existsSync(f) ? readFileSync(f, 'utf8') : null)), before, 'nothing in the checkout');
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('the history dedupes nothing: a second scan finds the posting again while the store does not know it', () => {
  const root = makeRoot();
  try {
    scan(root);
    const out = scan(root);
    assert.equal(count(out, 'New offers added'), 1);
    assert.deepEqual(foundUrls(root), [`${BOARD}/1001`], 'one row, not two');
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('a job in the store is skipped and leaves found.tsv; so is one in the memory', () => {
  const root = makeRoot();
  try {
    scan(root);
    addJob(root, { company: 'Fixture Defense', role: 'Strategic Finance Manager', url: `${BOARD}/1001` });
    const out = scan(root);
    assert.equal(count(out, 'New offers added'), 0);
    assert.equal(count(out, 'Duplicates'), 3, 'the URL and both city variants of its role');
    assert.deepEqual(foundUrls(root), [], 'the hunt added it: found.tsv lets it go');
  } finally { rmSync(root, { recursive: true, force: true }); }
  const other = makeRoot();
  try {
    forget(other, { url: `${BOARD}/1002`, company: 'Fixture Defense', role: 'Strategic Finance Manager' });
    const out = scan(other);
    assert.equal(count(out, 'New offers added'), 0);
    assert.equal(count(out, 'Duplicates'), 3);
  } finally { rmSync(other, { recursive: true, force: true }); }
});
