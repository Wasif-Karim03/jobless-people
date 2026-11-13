// tests/scan-ats-full-tier-and-location.test.mjs — the reverse sweep honours
// `skip_tiers` and an optional `location_filter_full` (2026-09-01).
//
// Why: a 1,250-board pilot returned 147 matches; 83 were Senior/Staff/
// Principal/Lead/Director titles the weekly scan drops via skip_tiers, and
// foreign postings leaked because a block list written for US company boards
// cannot name every country on 38,854 public boards. Mirrors
// scan-ats-full-title-filter-full.test.mjs.
import { readFileSync } from 'fs';
import { join } from 'path';
import { pathToFileURL } from 'url';
import { pass, fail, ROOT } from './helpers.mjs';

console.log('\nscan-ats-full — skip_tiers + location_filter_full');

const mod = await import(pathToFileURL(join(ROOT, 'scripts/scan/scan-ats-full.mjs')).href);
const { resolveLocationFilterConfig, resolveSkipTiers, passesFilters } = mod;

const blockList = { block: ['India'] };
const allowList = { allow: ['United States'] };

{
  const got = resolveLocationFilterConfig({ location_filter: blockList });
  if (got === blockList) pass('absent location_filter_full falls back to location_filter');
  else fail(`expected the location_filter object, got ${JSON.stringify(got)}`);
}
{
  const got = resolveLocationFilterConfig({ location_filter: blockList, location_filter_full: allowList });
  if (got === allowList) pass('location_filter_full overrides location_filter outright');
  else fail(`expected the location_filter_full object, got ${JSON.stringify(got)}`);
}
{
  if (resolveLocationFilterConfig({}) === undefined && resolveLocationFilterConfig(null) === undefined) pass('missing config resolves to undefined without throwing');
  else fail('missing config did not resolve to undefined');
}
{
  const a = resolveSkipTiers({});
  const b = resolveSkipTiers({ skip_tiers: ['Senior', 7, null, 'intern'] });
  if (Array.isArray(a) && a.length === 0) pass('absent skip_tiers resolves to [] (no tier skipped — the old behaviour)');
  else fail(`absent skip_tiers resolved to ${JSON.stringify(a)}`);
  if (JSON.stringify(b) === JSON.stringify(['senior', 'intern'])) pass('skip_tiers is lower-cased and non-strings are dropped');
  else fail(`skip_tiers normalised to ${JSON.stringify(b)}`);
}
{
  const filters = { titleFilter: () => true, locationFilter: () => true, contentFilter: null, titleFilterConfig: {}, skipTiers: ['senior'] };
  const senior = passesFilters({ title: 'Senior Software Engineer', location: 'Denver, CO', url: '' }, filters);
  const mid = passesFilters({ title: 'Software Engineer', location: 'Denver, CO', url: '' }, filters);
  const noSkip = passesFilters({ title: 'Senior Software Engineer', location: 'Denver, CO', url: '' }, { ...filters, skipTiers: [] });
  if (senior === false) pass('passesFilters drops a senior-tier title when skip_tiers says senior');
  else fail('senior title passed despite skip_tiers');
  if (mid === true) pass('passesFilters keeps a mid-tier title');
  else fail('mid title was dropped');
  if (noSkip === true) pass('an empty skip_tiers keeps the senior title (pre-change behaviour)');
  else fail('senior title dropped with empty skip_tiers');
}
{
  // The main ATS loop is not callable in isolation; pin its order in source.
  const src = readFileSync(join(ROOT, 'scripts/scan/scan-ats-full.mjs'), 'utf-8');
  const title = src.indexOf('if (!titleFilter(job.title)) continue;');
  const tier = src.indexOf('skipTiers.includes(classifyTier(job.title))) { droppedTier++; continue; }');
  const loc = src.indexOf('if (!locationFilter(job.location, job.url, job.title)) continue;');
  if (title > 0 && tier > title && loc > tier) pass('main loop checks the tier after the title and before the location');
  else fail(`main loop order wrong: title@${title} tier@${tier} location@${loc}`);
  if (src.includes('buildLocationFilter(resolveLocationFilterConfig(config))')) pass('main builds the location filter from the resolved (full-aware) config');
  else fail('main still builds the location filter from config.location_filter');
  if (src.includes('Tier-filtered:')) pass('run summary reports the tier drops');
  else fail('run summary has no Tier-filtered line');
}
