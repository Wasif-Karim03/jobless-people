// tests/provider-enrich.test.mjs — survivor detail enrichment (2026-09-01).
//
// A provider may export enrich(job, entry, ctx). scan.mjs calls it ONLY for
// postings that passed every list-level filter, merges usable fields, and
// re-runs the location / age / date / content filters on the result.
//
// Why it exists: a 726-posting Workday board handed the pipeline a UK posting
// listed as "3 Locations" and three postings 34-110 days old that carried no
// date behind Workday's "30+ Days Ago" label. The detail record had both.
//
// Pins: (1) workday's detail-URL derivation and detail parsing, (2) the
// merge rules in applyEnrichment, (3) that the scan loop calls enrich after
// preliminary dedup checks and before the survivor is queued, and re-applies the
// filters — a source guard, since the loop is not callable in isolation.
//
// Run:  node --test tests/provider-enrich.test.mjs

import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const workday = await import(pathToFileURL(join(ROOT, 'providers', 'workday.mjs')).href);
const { detailEndpoint, parseWorkdayDetail } = workday;
const { applyEnrichment, buildPostingAgeFilter } = await import(pathToFileURL(join(ROOT, 'scripts/scan/scan.mjs')).href);

const DAY = 86_400_000;

test('workday: detail endpoint derives from the public job URL', () => {
  assert.equal(
    detailEndpoint('https://relx.wd3.myworkdayjobs.com/relx/job/Raleigh-NC/Consulting-Data-Engineer_R111800-1'),
    'https://relx.wd3.myworkdayjobs.com/wday/cxs/relx/relx/job/Raleigh-NC/Consulting-Data-Engineer_R111800-1',
  );
  // Locale segment is dropped; query string is not part of the path.
  assert.equal(
    detailEndpoint('https://acme.wd5.myworkdayjobs.com/en-US/careers/job/Aurora-CO/Analyst_R1?src=x'),
    'https://acme.wd5.myworkdayjobs.com/wday/cxs/acme/careers/job/Aurora-CO/Analyst_R1',
  );
  assert.equal(detailEndpoint('https://boards.greenhouse.io/acme/jobs/1'), null);
  assert.equal(detailEndpoint(undefined), null);
});

test('workday: detail record yields the real date, the full location list, and body text', () => {
  const out = parseWorkdayDetail({ jobPostingInfo: {
    startDate: '2026-05-14',
    location: 'Raleigh, NC',
    additionalLocations: ['Aurora, CO', '   '],
    jobDescription: '<p>Hello <b>world</b></p>',
  } });
  assert.equal(out.postedAt, Date.parse('2026-05-14'));
  assert.equal(out.location, 'Raleigh, NC; Aurora, CO');
  assert.match(out.description, /Hello world/);
  // A malformed date must not produce a wrong date — the posting stays undated.
  assert.deepEqual(Object.keys(parseWorkdayDetail({ jobPostingInfo: { startDate: 'soon', location: 'Cambridge' } })), ['location']);
  assert.equal(parseWorkdayDetail({ jobPostingInfo: {} }), null);
  assert.equal(parseWorkdayDetail({}), null);
  assert.equal(parseWorkdayDetail(null), null);
});

test('workday: enrich() fetches the detail endpoint once, as JSON, and skips non-Workday URLs', async () => {
  const calls = [];
  const ctx = {
    fetchJson: async (url, opts) => {
      calls.push({ url, opts });
      return { jobPostingInfo: { startDate: '2026-08-31', location: 'Boca Raton, FL', additionalLocations: ['Alpharetta, GA', 'Aurora, CO'] } };
    },
    sleep: async () => {},
  };
  const entry = { name: 'RELX', careers_url: 'https://relx.wd3.myworkdayjobs.com/relx' };
  const job = { title: 'Software Engineer II', url: 'https://relx.wd3.myworkdayjobs.com/relx/job/Boca-Raton-FL/Software-Engineer-II_R112794-1', location: '3 Locations' };
  const out = await workday.default.enrich(job, entry, ctx);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://relx.wd3.myworkdayjobs.com/wday/cxs/relx/relx/job/Boca-Raton-FL/Software-Engineer-II_R112794-1');
  assert.equal(calls[0].opts.headers.accept, 'application/json');
  assert.equal(calls[0].opts.headers.origin, 'https://relx.wd3.myworkdayjobs.com');
  assert.equal(out.location, 'Boca Raton, FL; Alpharetta, GA; Aurora, CO');
  assert.equal(out.postedAt, Date.parse('2026-08-31'));
  // enrich() returns a partial; it never mutates the job itself.
  assert.equal(job.location, '3 Locations');
  assert.equal(await workday.default.enrich({ url: 'https://example.com/x' }, entry, ctx), null);
  assert.equal(calls.length, 1, 'a non-Workday URL costs no request');
});

test('scan: applyEnrichment replaces placeholders, keeps free list data, ignores junk', () => {
  const job = { title: 'T', url: 'u', location: '3 Locations', description: 'from list' };
  const same = applyEnrichment(job, { postedAt: 1000, location: ' Cambridge; London Wall ', description: 'from detail', salary: { min: 1 } });
  assert.equal(same, job, 'mutates and returns the same object');
  assert.equal(job.postedAt, 1000);
  assert.equal(job.location, 'Cambridge; London Wall');
  assert.equal(job.description, 'from list', 'a description the list shipped for free is kept');
  assert.deepEqual(job.salary, { min: 1 });
  applyEnrichment(job, { postedAt: NaN, location: '   ', description: '' });
  assert.equal(job.postedAt, 1000, 'NaN never overwrites a date');
  assert.equal(job.location, 'Cambridge; London Wall', 'blank never overwrites a location');
  assert.equal(applyEnrichment(job, null), job);
  assert.equal(applyEnrichment(job, 'junk'), job);
  assert.equal(applyEnrichment(null, { postedAt: 1 }), null);
});

test('scan: an undated list posting passes the age cap; the detail date can fail it', () => {
  const cap = buildPostingAgeFilter(20);
  assert.equal(cap(undefined), true, 'missing data is never penalised');
  assert.equal(cap(Date.now() - 35 * DAY), false, 'the real date is');
  assert.equal(cap(Date.now() - 5 * DAY), true);
});

test('scan: the loop enriches survivors only — after dedup, before queueing — and re-filters', () => {
  const src = readFileSync(join(ROOT, 'scripts/scan/scan.mjs'), 'utf8');
  const call = src.indexOf('provider.enrich(job, company, ctx)');
  const dedup = src.indexOf('seenCompanyRoles.add(key);');
  const queue = src.indexOf('newOffers.push({');
  assert.ok(call > 0, 'scripts/scan/scan.mjs calls provider.enrich');
  assert.ok(dedup > call && dedup < queue, 'accepted dedup identities are committed after enrichment, before queueing');
  assert.ok(call < queue, 'enrich runs before the survivor is queued');
  for (const reFilter of [
    'locationFilter(job.location, job.url, job.title)',
    'postingAgeFilter(job.postedAt)',
    'postedDateFilter(job.postedAt)',
    'contentFilter(job.description',
  ]) {
    const at = src.indexOf(reFilter, call);
    assert.ok(at > call && at < queue, `${reFilter} is re-applied after enrichment`);
  }
  assert.ok(src.includes("company.enrich !== false"), 'a portal entry can opt out with enrich: false');
});
