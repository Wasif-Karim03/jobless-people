#!/usr/bin/env node
// Startup and new-grad discovery from public lists, filtered by the same portals.yml rules as
// the curated scan (title, seniority tier, location, posting age, blacklist, URL and
// company+role dedup) plus a staffing-agency exclusion.
//
//   --source yc        every hiring Y Combinator company's public jobs page (startups, mostly 1–200 people)
//   --source simplify  Simplify's public New-Grad-Positions dataset (links to employers' own postings)
//
//   node scripts/scan/startup-sources-scan.mjs --source yc --since 60 [--max-experience 2] [--dry-run] [--json] [--progress-json]
//   node scripts/scan/startup-sources-scan.mjs --source simplify --since 60 [--dry-run] [--json]
//
// Public reads only: no login, no application, no LLM. Results are leads; the packet runner
// verifies each posting again before any document is prepared.
import { isMainModule } from '../../lib/shared/is-main-module.mjs';
import { loadPortals } from '../../lib/scan/portals.mjs';
import { DEFAULT_USER_AGENT } from '../../lib/shared/user-agent.mjs';
import { localToday } from '../../lib/shared/local-today.mjs';
import { isStaffingAgency } from '../../lib/scan/staffing.mjs';
import { YC_HIRING_URL, YC_ORIGIN, ycHiringCompanies, ycCompanyJobs } from '../../lib/scan/yc-jobs.mjs';
import { SIMPLIFY_NEWGRAD_URL, simplifyOffers } from '../../lib/scan/simplify.mjs';
import { filterBlacklistedOffers } from './scan-ats-full.mjs';
import {
  buildTitleFilter, buildLocationFilter, buildPostingAgeFilter, loadSeenUrls, loadSeenCompanyRoles,
  companyRoleDedupKey, normalizeUrlForDedup, appendToFound, appendToScanHistory, loadBlacklist,
} from './scan.mjs';

const USAGE = 'Usage: startup-sources-scan.mjs --source yc|simplify [--since N] [--max-experience N] [--limit N] [--concurrency N] [--dry-run] [--json] [--progress-json]';

export function parseArgs(argv) {
  const args = argv.slice(2), value = flag => { const i = args.indexOf(flag); return i >= 0 ? args[i + 1] : undefined; };
  const known = new Set(['--source', '--since', '--max-experience', '--limit', '--concurrency', '--dry-run', '--json', '--progress-json', '--help']);
  for (let i = 0; i < args.length; i++) {
    if (!known.has(args[i])) throw Error(`Unknown argument ${args[i]}. ${USAGE}`);
    if (['--source', '--since', '--max-experience', '--limit', '--concurrency'].includes(args[i])) i++;
  }
  const int = (flag, fallback, min, max) => {
    const raw = value(flag); if (raw === undefined) return fallback;
    const n = Number(raw); if (!Number.isInteger(n) || n < min || n > max) throw Error(`${flag} must be an integer from ${min} to ${max}`);
    return n;
  };
  const source = value('--source');
  if (!['yc', 'simplify'].includes(source)) throw Error(USAGE);
  return {
    source, sinceDays: int('--since', 60, 1, 180), maxExperience: int('--max-experience', 2, 0, 20),
    limit: int('--limit', 400, 1, 5000), concurrency: int('--concurrency', 4, 1, 8),
    dryRun: args.includes('--dry-run'), json: args.includes('--json'), progress: args.includes('--progress-json'), help: args.includes('--help'),
  };
}

async function getText(url, { maxBytes, fetchImpl = fetch } = {}) {
  const response = await fetchImpl(url, { headers: { 'User-Agent': DEFAULT_USER_AGENT, Accept: 'text/html,application/json' }, redirect: 'follow', signal: AbortSignal.timeout(25_000) });
  if (!response.ok) { const error = Error(`HTTP ${response.status}`); error.status = response.status; throw error; }
  if (Number(response.headers.get('content-length')) > maxBytes) throw Error('Response exceeds size limit');
  const chunks = []; let bytes = 0;
  if (response.body) for await (const chunk of response.body) { bytes += chunk.length; if (bytes > maxBytes) throw Error('Response exceeds size limit'); chunks.push(chunk); }
  return Buffer.concat(chunks.map(c => Buffer.from(c))).toString('utf8');
}

export const YC_ENGINEERING_TITLE = /\b(?:founding|product|forward[- ]deployed|generalist|full[- ]stack)\s+(?:software\s+)?engineer\b/i;

/** Apply the shared discovery filters. Pure apart from the supplied predicates. */
export function screenOffers(offers, { titleFilter, tierDrop, locationFilter, postingAgeFilter, seenUrls, seenCompanyRoles, maxExperience = Infinity }) {
  const counts = { scanned: 0, title: 0, tier: 0, location: 0, age: 0, experience: 0, type: 0, staffing: 0, dupes: 0 }, kept = [], seen = new Set();
  for (const o of offers) {
    counts.scanned++;
    if (o.type && !/full.?time/i.test(o.type)) { counts.type++; continue; }
    // YC startups title engineering roles "Founding/Product/Forward Deployed Engineer". Accept those only when
    // the posting states an experience requirement within the owner's limit (never when it is unknown).
    // The startup phrase stands in for a configured positive, so every configured negative (Sales, Manager, ...) still applies.
    const startupTitle = /^yc-/.test(o.source || '') && o.experienceYears != null && o.experienceYears <= maxExperience && YC_ENGINEERING_TITLE.test(o.title) && titleFilter(o.title.replace(YC_ENGINEERING_TITLE, 'Software Engineer'));
    if (!titleFilter(o.title) && !startupTitle) { counts.title++; continue; }
    if (tierDrop(o.title)) { counts.tier++; continue; }
    if (!locationFilter(o.location, o.url, o.title)) { counts.location++; continue; }
    if (!postingAgeFilter(o.postedAt ?? null)) { counts.age++; continue; }
    if (o.experienceYears != null && o.experienceYears > maxExperience) { counts.experience++; continue; }
    if (isStaffingAgency(o.company)) { counts.staffing++; continue; }
    const key = normalizeUrlForDedup(o.url), role = companyRoleDedupKey(o.company, o.title);
    if (seenUrls.has(key) || seen.has(key) || seenCompanyRoles.has(role)) { counts.dupes++; continue; }
    seen.add(key); seenCompanyRoles.add(role); kept.push(o);
  }
  return { kept, counts };
}

async function pool(items, limit, worker) {
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, async () => { while (next < items.length) await worker(items[next++]); }));
}

export async function collect(opts, { fetchImpl = fetch, now = new Date(), log = () => {}, progress = () => {} } = {}) {
  if (opts.source === 'simplify') {
    progress({ state: 'running', company: 'Simplify new-grad list', provider: 'simplify', completed: 0, total: 1 });
    const offers = simplifyOffers(JSON.parse(await getText(SIMPLIFY_NEWGRAD_URL, { maxBytes: 40_000_000, fetchImpl })), { now, sinceDays: opts.sinceDays });
    progress({ state: 'completed', company: 'Simplify new-grad list', provider: 'simplify', completed: 1, total: 1 });
    return { offers, errors: 0, companies: 1, blocked: false };
  }
  const companies = ycHiringCompanies(JSON.parse(await getText(YC_HIRING_URL, { maxBytes: 30_000_000, fetchImpl })));
  const offers = []; let done = 0, errors = 0, gone = 0, blocked = false;
  await pool(companies, opts.concurrency, async company => {
    if (blocked) return;
    try {
      const html = await getText(`${YC_ORIGIN}/companies/${company.slug}/jobs`, { maxBytes: 4_000_000, fetchImpl });
      offers.push(...ycCompanyJobs(html, company, { now }));
    } catch (error) {
      if (error.status === 404 || error.status === 410) gone++; else errors++; // a removed company page is not a coverage failure
      if (error.status === 429 || error.status === 403) { blocked = true; log(`YC paused requests (HTTP ${error.status}); stopping with partial coverage.`); }
    }
    done++;
    if (done % 50 === 0 || done === companies.length) progress({ state: 'running', company: `YC companies (${company.name})`, provider: 'yc', completed: done, total: companies.length });
    await new Promise(resolve => setTimeout(resolve, 120 + Math.floor(Math.random() * 180)));
  });
  return { offers, errors, gone, companies: companies.length, scannedCompanies: done, blocked };
}

async function main() {
  let opts;
  try { opts = parseArgs(process.argv); } catch (error) { console.error(error.message); process.exit(2); }
  if (opts.help) { console.log(USAGE); return; }
  const log = opts.json ? (...a) => console.error(...a) : (...a) => console.log(...a);
  const config = loadPortals();
  const skipTiers = Array.isArray(config?.skip_tiers) ? config.skip_tiers.map(t => String(t).toLowerCase()) : [];
  const { classifyTier } = await import('../../lib/hunt/classify-tier.mjs');
  const filters = {
    titleFilter: buildTitleFilter(config?.title_filter),
    tierDrop: title => skipTiers.includes(classifyTier(title)),
    locationFilter: buildLocationFilter(config?.location_filter),
    postingAgeFilter: buildPostingAgeFilter(opts.sinceDays),
    seenUrls: loadSeenUrls().seen, seenCompanyRoles: loadSeenCompanyRoles(),
    maxExperience: opts.source === 'yc' ? opts.maxExperience : Infinity,
  };
  const progress = p => { if (opts.progress) console.log('PACKET_PROGRESS ' + JSON.stringify(p)); };
  const result = await collect(opts, { log, progress });
  const { kept, counts } = screenOffers(result.offers, filters);
  const offers = filterBlacklistedOffers(kept, loadBlacklist()).offers.sort((a, b) => (b.postedAt || 0) - (a.postedAt || 0)).slice(0, opts.limit);
  const coverage = result.blocked || result.errors ? 'partial' : 'completed';
  let saved = false;
  if (offers.length && !opts.dryRun) {
    await appendToFound(offers);
    await appendToScanHistory(offers, localToday());
    saved = true;
  }
  const summary = { source: opts.source, sinceDays: opts.sinceDays, companies: result.companies, scannedCompanies: result.scannedCompanies ?? result.companies, errors: result.errors, coverage, filtered: counts, kept: offers.length, saved };
  if (opts.json) console.log(JSON.stringify({ ...summary, offers }));
  else if (!opts.progress) {
    log(`${opts.source} scan: ${counts.scanned} listings, ${offers.length} kept (${coverage}); filtered ${JSON.stringify(counts)}`);
    for (const o of offers) log(`  + ${o.posted || 'n/a'} | ${o.company} | ${o.title} | ${o.location || 'N/A'}\n    ${o.url}`);
  } else console.log('STARTUP_SOURCES ' + JSON.stringify(summary));
}

if (isMainModule(import.meta.url)) main().catch(error => { console.error(error.message); process.exit(1); });
