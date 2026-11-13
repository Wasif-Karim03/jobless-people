#!/usr/bin/env node

/**
 * linkedin-guest-scan.mjs — LinkedIn guest (unauthenticated) discovery scanner.
 *
 * scan.mjs walks the boards you curate in portals.yml; scan-ats-full.mjs walks
 * the public ATS registries. Both are blind to the large class of employers
 * that run Workday/Taleo/iCIMS/SuccessFactors behind their own corporate
 * domain and never appear in a public aggregator dataset — which in practice
 * is most local employers. LinkedIn indexes them anyway.
 *
 * This scanner reads LinkedIn's public guest endpoints (no login, no cookies):
 *
 *   search: /jobs-guest/jobs/api/seeMoreJobPostings/search?keywords=&location=&f_TPR=&start=
 *           → an HTML fragment of 10 job cards per page
 *   detail: /jobs-guest/jobs/api/jobPosting/{id}   (only with --with-jd)
 *
 * Everything downstream — title/location filtering, seniority tiers, the
 * blacklist, dedup, and both writers — is the same machinery scan.mjs uses, so
 * results land in data/scan/found.tsv and data/scan/history.tsv in the identical
 * shape. Zero LLM tokens.
 *
 * Politeness: requests are strictly sequential with a jittered ~1.2-2.0s gap.
 * LinkedIn answers an over-eager client with HTTP 429 or its own 999 code; both
 * end that keyword's pagination cleanly rather than triggering a retry storm.
 *
 * Usage:
 *   node scripts/scan/linkedin-guest-scan.mjs                       # profile.yml scan.queries and scan.locations[0], last 5 days
 *   node scripts/scan/linkedin-guest-scan.mjs --location "Denver, Colorado, United States"
 *   node scripts/scan/linkedin-guest-scan.mjs --since-days 3        # tighter recency window
 *   node scripts/scan/linkedin-guest-scan.mjs --keywords "Data Analyst,Data Engineer"
 *   node scripts/scan/linkedin-guest-scan.mjs --limit 40            # cap NEW offers written
 *   node scripts/scan/linkedin-guest-scan.mjs --with-jd             # also fetch full JD bodies (slow)
 *   node scripts/scan/linkedin-guest-scan.mjs --dry-run --verbose   # preview, write nothing
 *   node scripts/scan/linkedin-guest-scan.mjs --json                # machine-readable result on stdout
 *   node scripts/scan/linkedin-guest-scan.mjs --help
 */

import { writeFileSync, existsSync, mkdirSync } from 'fs';
import { pathToFileURL } from 'url';
import path from 'path';
import * as yaml from 'js-yaml';
import { localToday, postedDay } from '../../lib/shared/local-today.mjs';
import { isMainModule } from '../../lib/shared/is-main-module.mjs';

import {
  buildTitleFilter,
  buildLocationFilter,
  buildPostingAgeFilter,
  buildContentFilter,
  buildCountryEligibilityFilter,
  buildVisaFilter,
  loadCandidateCountry,
  matchedTitleKeywords,
  loadSeenUrls,
  loadSeenCompanyRoles,
  companyRoleDedupKey,
  normalizeUrlForDedup,
  appendToFound,
  appendToScanHistory,
  loadBlacklist,
} from './scan.mjs';
import { filterBlacklistedOffers } from './scan-ats-full.mjs';
import { normalizeCompany } from '../../lib/shared/names.mjs';
import { paths } from '../../lib/root.mjs';
import { readProfile } from '../../lib/profile.mjs';
import { loadPortals } from '../../lib/scan/portals.mjs';

// ── Config ──────────────────────────────────────────────────────────

const PORTALS_PATH = paths().portals;

const SEARCH_ENDPOINT = 'https://www.linkedin.com/jobs-guest/jobs/api/seeMoreJobPostings/search';
const DETAIL_ENDPOINT = 'https://www.linkedin.com/jobs-guest/jobs/api/jobPosting';

// The guest endpoints 4xx a non-browser agent outright. This UA string is the
// probed-working one; treat it as part of the endpoint contract, not styling.
const USER_AGENT = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0 Safari/537.36';

const PAGE_SIZE = 10;          // cards per search page — server-fixed
const MAX_PAGES = 12;          // 120 cards per keyword; LinkedIn thins out well before this
const SLEEP_MIN_MS = 1200;
const SLEEP_MAX_MS = 2000;
const REQUEST_TIMEOUT_MS = 20_000;

// The searches: profile.yml scan.queries, else these. One request per portals.yml title keyword would be
// ~45 requests at ~1.6s each, for heavily overlapping result sets. These ten cover the same tracks
// (data/analytics, engineering, BI, finance/ops) at a fifth of the traffic.
const GENERIC_KEYWORDS = [
  'Data Analyst',
  'Business Analyst',
  'Data Engineer',
  'Software Engineer',
  'Business Intelligence Analyst',
  'Data Scientist',
  'Full Stack Developer',
  'Analytics Engineer',
  'Financial Analyst',
  'Operations Analyst',
];

const GENERIC_LOCATION = 'United States';

const list = (v) => (Array.isArray(v) ? v.map(s => String(s ?? '').trim()).filter(Boolean) : []);
// The profile's searches and first location, else the generic ones.
export function profileDefaults(profile = readProfile()) {
  const queries = list(profile?.scan?.queries);
  return { keywords: queries.length ? queries : GENERIC_KEYWORDS, location: list(profile?.scan?.locations)[0] || GENERIC_LOCATION };
}

// Fallback seniority gate, used only when portals.yml sets no skip_tiers (the
// shared classifier in classify-tier.mjs is preferred and loaded lazily below).
const SENIOR_TITLE_RE = /\b(senior|sr\.?|staff|principal|lead|director|head of|avp|vp|vice president|chief|manager|mgr\.?)\b/i;

// ── CLI args ────────────────────────────────────────────────────────

const KNOWN_FLAGS = [
  '--dry-run', '--location', '--since-days', '--limit', '--keywords',
  '--with-jd', '--json', '--verbose', '--help', '-h',
];

const VALUE_FLAGS = ['--location', '--since-days', '--limit', '--keywords'];

const USAGE = `Usage:
  node scripts/scan/linkedin-guest-scan.mjs                       # profile.yml scan.queries and scan.locations[0], last 5 days
  node scripts/scan/linkedin-guest-scan.mjs --location "<str>"    # LinkedIn location string (default: scan.locations[0], else ${GENERIC_LOCATION})
  node scripts/scan/linkedin-guest-scan.mjs --since-days <n>      # recency window in days (default: 5)
  node scripts/scan/linkedin-guest-scan.mjs --keywords "a,b,c"    # override the default search terms
  node scripts/scan/linkedin-guest-scan.mjs --limit <n>           # max NEW offers written (default: 100)
  node scripts/scan/linkedin-guest-scan.mjs --with-jd             # also fetch each match's full JD body (slow)
  node scripts/scan/linkedin-guest-scan.mjs --dry-run             # preview without writing files
  node scripts/scan/linkedin-guest-scan.mjs --json                # machine-readable result on stdout
  node scripts/scan/linkedin-guest-scan.mjs --verbose             # log per-page fetch detail
  node scripts/scan/linkedin-guest-scan.mjs --help                # print this usage block and exit`;

export function parseArgs(argv) {
  const args = argv.slice(2);

  if (args.includes('--help') || args.includes('-h')) {
    console.log(USAGE);
    process.exit(0);
  }

  // A value-taking flag's space-separated value must not be mistaken for an
  // unrecognized flag just because it starts with `-` (e.g. `--keywords -x`).
  const consumedValueIndices = new Set();
  args.forEach((a, idx) => {
    if (VALUE_FLAGS.includes(a) && args[idx + 1] !== undefined && !args[idx + 1].startsWith('--')) {
      consumedValueIndices.add(idx + 1);
    }
  });

  const unknownFlags = args.filter((a, idx) =>
    a.startsWith('-') && !consumedValueIndices.has(idx) && !KNOWN_FLAGS.includes(a.split('=')[0]));
  if (unknownFlags.length) {
    console.error(`Error: unrecognized flag(s): ${unknownFlags.join(', ')}. Valid flags: ${KNOWN_FLAGS.join(', ')}`);
    process.exit(1);
  }

  const valueOf = (flag) => {
    const idx = args.indexOf(flag);
    if (idx !== -1 && args[idx + 1] && !args[idx + 1].startsWith('--')) return args[idx + 1];
    const kv = args.find(a => a.startsWith(flag + '='));
    return kv ? kv.split('=').slice(1).join('=') : null;
  };

  const sinceDays = Number(valueOf('--since-days')) || 5;
  const limit = Number(valueOf('--limit')) || 100;
  const defaults = profileDefaults();
  const location = valueOf('--location') || defaults.location;
  const keywordsArg = valueOf('--keywords');
  const keywords = keywordsArg
    ? keywordsArg.split(',').map(s => s.trim()).filter(Boolean)
    : defaults.keywords;
  if (!keywords.length) {
    console.error('Error: --keywords was given but resolved to an empty list.');
    process.exit(1);
  }

  return {
    sinceDays,
    limit,
    location,
    keywords,
    withJd: args.includes('--with-jd'),
    dryRun: args.includes('--dry-run'),
    json: args.includes('--json'),
    verbose: args.includes('--verbose'),
  };
}

// ── HTML card parsing ───────────────────────────────────────────────

const ENTITIES = {
  '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"',
  '&#39;': "'", '&apos;': "'", '&nbsp;': ' ',
};

export function decodeEntities(s) {
  return String(s ?? '')
    .replace(/&#(\d+);/g, (_, d) => String.fromCharCode(Number(d)))
    .replace(/&(?:amp|lt|gt|quot|#39|apos|nbsp);/g, m => ENTITIES[m] ?? m);
}

function textOf(html) {
  return decodeEntities(String(html ?? '').replace(/<[^>]*>/g, ' '))
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Pull the JD body out of a guest jobPosting detail page.
 *
 * The page wraps the description in `show-more-less-html__markup`; everything
 * before it is sign-in chrome that would otherwise dominate the extracted text
 * (~800 chars of "Sign in to evaluate your skills" boilerplate on every posting,
 * which would poison any content filter or fingerprint downstream). Falls back
 * to the whole page's text if the container is ever renamed.
 */
export function extractJdBody(html) {
  const m = /<div[^>]*class="[^"]*show-more-less-html__markup[^"]*"[^>]*>([\s\S]*?)<\/div>/i.exec(String(html ?? ''));
  return m ? textOf(m[1]) : textOf(html);
}

/** The canonical posting id is the trailing run of digits in /jobs/view/{slug}-{id}. */
export function jobIdFromUrl(url) {
  const m = /\/jobs\/view\/[^/?#]*?(\d{6,})(?:[/?#]|$)/.exec(String(url ?? ''));
  return m ? m[1] : null;
}

/**
 * Parse one search-page HTML fragment into card objects.
 *
 * Any card missing a usable URL/id/title is skipped rather than throwing — a
 * single malformed card must never end a keyword's pagination.
 */
export function parseSearchCards(html) {
  const cards = [];
  // Each result is one <li>; splitting on it keeps field extraction scoped so
  // a missing element in card N cannot borrow card N+1's value.
  const chunks = String(html ?? '').split(/<li>/i).slice(1);
  for (const chunk of chunks) {
    try {
      const hrefMatch = /class="[^"]*base-card__full-link[^"]*"[^>]*href="([^"]+)"/i.exec(chunk)
        || /href="(https:\/\/[a-z.]*linkedin\.com\/jobs\/view\/[^"]+)"/i.exec(chunk);
      if (!hrefMatch) continue;
      const rawUrl = decodeEntities(hrefMatch[1]);
      const id = jobIdFromUrl(rawUrl);
      if (!id) continue;

      const titleMatch = /<h3[^>]*class="[^"]*base-search-card__title[^"]*"[^>]*>([\s\S]*?)<\/h3>/i.exec(chunk);
      const companyMatch = /<h4[^>]*class="[^"]*base-search-card__subtitle[^"]*"[^>]*>([\s\S]*?)<\/h4>/i.exec(chunk);
      const locationMatch = /<span[^>]*class="[^"]*job-search-card__location[^"]*"[^>]*>([\s\S]*?)<\/span>/i.exec(chunk);
      const dateMatch = /<time[^>]*datetime="(\d{4}-\d{2}-\d{2})"/i.exec(chunk);

      const title = titleMatch ? textOf(titleMatch[1]) : '';
      if (!title) continue;

      cards.push({
        id,
        url: `https://www.linkedin.com/jobs/view/${id}`,
        title,
        company: companyMatch ? textOf(companyMatch[1]) : '',
        location: locationMatch ? textOf(locationMatch[1]) : '',
        postedAtIso: dateMatch ? dateMatch[1] : null,
      });
    } catch {
      // Malformed card — skip it, keep the page.
    }
  }
  return cards;
}

// ── HTTP ────────────────────────────────────────────────────────────

const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const jitteredPause = () => sleep(SLEEP_MIN_MS + Math.floor(Math.random() * (SLEEP_MAX_MS - SLEEP_MIN_MS)));

/**
 * Fetch a guest URL as text.
 * @returns {{ok: true, text: string} | {ok: false, status: number|null, blocked: boolean, error: string}}
 *   `blocked` marks 429 / 999 — the caller must stop that keyword, not retry.
 */
async function fetchGuest(url) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': USER_AGENT,
        'Accept': 'text/html,application/xhtml+xml,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
      },
      signal: controller.signal,
    });
    if (!res.ok) {
      return { ok: false, status: res.status, blocked: res.status === 429 || res.status === 999, error: `HTTP ${res.status}` };
    }
    return { ok: true, text: await res.text() };
  } catch (err) {
    return { ok: false, status: null, blocked: false, error: err.name === 'AbortError' ? 'timeout' : err.message };
  } finally {
    clearTimeout(timer);
  }
}

function searchUrl({ keyword, location, sinceDays, start }) {
  const params = new URLSearchParams({
    keywords: keyword,
    location,
    f_TPR: `r${Math.max(1, Math.round(sinceDays * 86400))}`,
    start: String(start),
  });
  return `${SEARCH_ENDPOINT}?${params}`;
}

// ── Main ────────────────────────────────────────────────────────────

// Supplemental descriptions must pass the same configured content/eligibility
// rules as direct ATS listings. Missing text remains unknown, never verified.
export function screenEnrichedOffers(offers, config, candidateCountry) {
  const content=buildContentFilter(config?.content_filter);
  const country=buildCountryEligibilityFilter(config?.country_eligibility_filter,candidateCountry);
  const visa=buildVisaFilter(config?.visa_filter);
  const counts={filteredContent:0,filteredCountryEligibility:0,filteredVisa:0};
  const kept=offers.filter(o=>{
    if(!content(o.description,matchedTitleKeywords(o.title,config?.title_filter))){counts.filteredContent++;return false;}
    if(!country(o.description)){counts.filteredCountryEligibility++;return false;}
    if(!visa(o.description)){counts.filteredVisa++;return false;}
    return true;
  });
  return {offers:kept,...counts};
}

async function main() {
  const opts = parseArgs(process.argv);
  const log = opts.json ? (...a) => console.error(...a) : (...a) => console.log(...a);

  if (!existsSync(PORTALS_PATH)) {
    console.error('Error: portals.yml not found. Run onboarding first — this scan reuses its title_filter/location_filter.');
    process.exit(1);
  }
  let config;
  try { config = loadPortals(); } catch (err) { console.error(`Error: failed to parse ${err.message}`); process.exit(1); }

  const titleFilter = buildTitleFilter(config?.title_filter);
  const locationFilter = buildLocationFilter(config?.location_filter);
  const postingAgeFilter = buildPostingAgeFilter(Math.min(Number(config?.max_posting_age_days)||opts.sinceDays,opts.sinceDays));
  if (!config?.title_filter?.positive?.length) {
    console.error('⚠️  portals.yml has no title_filter.positive — every LinkedIn card will match. Consider adding keywords.');
  }

  // Seniority tiers: prefer the shared classifier scan.mjs uses; fall back to a
  // local regex only if portals.yml declares no skip_tiers.
  const skipTiers = Array.isArray(config?.skip_tiers)
    ? config.skip_tiers.filter(t => typeof t === 'string').map(t => t.toLowerCase())
    : [];
  let tierDrop;
  if (skipTiers.length) {
    const mod = await import('../../lib/hunt/classify-tier.mjs');
    const classifyTier = mod.classifyTier || mod.default;
    tierDrop = (title) => skipTiers.includes(classifyTier(title));
  } else {
    tierDrop = (title) => SENIOR_TITLE_RE.test(title);
  }

  const date = localToday();
  const { seen: seenUrls } = loadSeenUrls();
  const seenCompanyRoles = loadSeenCompanyRoles();
  const blacklist = loadBlacklist();

  log(`LinkedIn guest scan — ${opts.keywords.length} keyword(s) | ${opts.location} | since ${opts.sinceDays}d | limit ${opts.limit}${opts.withJd ? ' | +jd' : ''}${opts.dryRun ? ' | DRY RUN' : ''}`);

  const counters = {
    pagesFetched: 0,
    cardsScanned: 0,
    filteredTitle: 0,
    filteredTier: 0,
    filteredLocation: 0,
    filteredAge: 0,
    cappedKeywords: 0,
    dupesUrl: 0,
    dupesCompanyRole: 0,
    fetchErrors: 0,
    blockedKeywords: 0,
  };
  const newOffers = [];
  const seenThisRun = new Set();
  let limitHit = false;

  keywordLoop:
  for (const keyword of opts.keywords) {
    let kwFound = 0;
    let kwKept = 0;
    const kwUrls = new Set();

    for (let page = 0; page < MAX_PAGES; page++) {
      if (newOffers.length >= opts.limit) { limitHit = true; break keywordLoop; }

      const url = searchUrl({ keyword, location: opts.location, sinceDays: opts.sinceDays, start: page * PAGE_SIZE });
      const res = await fetchGuest(url);
      await jitteredPause();

      if (!res.ok) {
        if (res.blocked) {
          counters.blockedKeywords++;
          log(`  ⚠️  ${keyword}: rate-limited (${res.error}) at start=${page * PAGE_SIZE} — moving to next keyword`);
        } else {
          counters.fetchErrors++;
          if (opts.verbose) log(`  ✗ ${keyword} start=${page * PAGE_SIZE}: ${res.error}`);
        }
        break;
      }

      counters.pagesFetched++;
      const cards = parseSearchCards(res.text);
      if (opts.verbose) log(`  · ${keyword} start=${page * PAGE_SIZE}: ${cards.length} cards`);
      if (!cards.length) break;

      // LinkedIn silently recycles page 1 once it runs out of results; a page
      // whose every card was already seen for this keyword means the end.
      const fresh = cards.filter(c => !kwUrls.has(c.url));
      if (!fresh.length) break;
      for (const c of cards) kwUrls.add(c.url);

      for (const card of fresh) {
        counters.cardsScanned++;
        kwFound++;

        if (!titleFilter(card.title)) { counters.filteredTitle++; continue; }
        if (tierDrop(card.title)) { counters.filteredTier++; continue; }
        if (!locationFilter(card.location,card.url,card.title)) { counters.filteredLocation++; continue; }
        if (!postingAgeFilter(card.postedAtIso?Date.parse(`${card.postedAtIso}T00:00:00Z`):null)) { counters.filteredAge++; continue; }

        const dedupUrl = normalizeUrlForDedup(card.url);
        if (seenUrls.has(dedupUrl) || seenThisRun.has(dedupUrl)) { counters.dupesUrl++; continue; }

        // The URL dedup alone is weak here: a role already in the tracker via
        // its ATS URL has a completely different LinkedIn URL, so company+role
        // is the check that actually catches it.
        const crKey = companyRoleDedupKey(card.company, card.title);
        if (seenCompanyRoles.has(crKey)) { counters.dupesCompanyRole++; continue; }

        seenThisRun.add(dedupUrl);
        seenCompanyRoles.add(crKey);
        kwKept++;

        newOffers.push({
          url: card.url,
          title: card.title,
          company: card.company,
          location: card.location,
          postedAt: card.postedAtIso ? Date.parse(`${card.postedAtIso}T00:00:00Z`) : null,
          source: `LinkedIn — ${keyword}`,
          keyword,
          matchedKeywords: matchedTitleKeywords(card.title, config?.title_filter),
          linkedinId: card.id,
        });

        if (newOffers.length >= opts.limit) { limitHit = true; break keywordLoop; }
      }

      if (page===MAX_PAGES-1 && cards.length>=PAGE_SIZE) counters.cappedKeywords++;
      if (cards.length < PAGE_SIZE) break; // short page = last page
    }

    log(`  ${keyword}: ${kwFound} cards, ${kwKept} kept`);
  }

  const blacklistResult = filterBlacklistedOffers(newOffers, blacklist);
  let offers = blacklistResult.offers;
  offers.sort((a, b) => (b.postedAt || 0) - (a.postedAt || 0));

  // Full JD bodies, opt-in: one extra request per kept offer.
  if (opts.withJd && offers.length) {
    log(`\nFetching ${offers.length} JD bodies (--with-jd)...`);
    for (const o of offers) {
      const res = await fetchGuest(`${DETAIL_ENDPOINT}/${o.linkedinId}`);
      await jitteredPause();
      if (res.ok) {
        o.description = extractJdBody(res.text).slice(0, 20000);
      } else {
        counters.fetchErrors++;
        if (res.blocked) { log('  ⚠️  rate-limited fetching JD bodies — stopping JD fetch'); break; }
        if (opts.verbose) log(`  ✗ jd ${o.linkedinId}: ${res.error}`);
      }
    }
  }

  const detailScreen=screenEnrichedOffers(offers,config,loadCandidateCountry());
  offers=detailScreen.offers;
  const coverageStatus=(counters.fetchErrors||counters.blockedKeywords||counters.cappedKeywords||limitHit)?'partial':'completed';

  log(`\n${'━'.repeat(45)}`);
  log(`LinkedIn Guest Scan — ${date}`);
  log(`${'━'.repeat(45)}`);
  log(`Keywords:           ${opts.keywords.length} (${counters.pagesFetched} pages fetched)`);
  log(`Cards scanned:      ${counters.cardsScanned}`);
  log(`Coverage:           ${coverageStatus}${coverageStatus==='partial'?' — results are not an exhaustive search':''}`);
  log(`Filtered by age:    ${counters.filteredAge}`);
  log(`Filtered by detail: ${detailScreen.filteredContent+detailScreen.filteredCountryEligibility+detailScreen.filteredVisa}`);
  log(`Filtered by title:  ${counters.filteredTitle}`);
  log(`Filtered by tier:   ${counters.filteredTier}`);
  log(`Filtered by locn:   ${counters.filteredLocation}`);
  if (blacklist.size > 0) log(`Blacklisted:        ${blacklistResult.filteredBlacklist} skipped`);
  log(`Duplicates:         ${counters.dupesUrl} by URL, ${counters.dupesCompanyRole} by company+role`);
  if (counters.fetchErrors) log(`Fetch errors:       ${counters.fetchErrors}`);
  if (counters.blockedKeywords) log(`Rate-limited:       ${counters.blockedKeywords} keyword(s) cut short`);
  log(`New matches:        ${offers.length}${limitHit ? ` (--limit ${opts.limit} reached)` : ''}`);

  if (offers.length) {
    log('\nNew offers:');
    for (const o of offers) {
      const posted = postedDay(o.postedAt) || 'n/a';
      log(`  + [linkedin] ${posted} | ${o.company || 'N/A'} | ${o.title} | ${o.location || 'N/A'}\n    ${o.url}`);
    }
  }

  let saved = false;
  if (offers.length && !opts.dryRun) {
    await appendToFound(offers);
    await appendToScanHistory(offers, date);
    saved = true;
    log(`\nResults saved to ${paths().scanFound} and ${paths().scanHistory}`);
  }

  if (opts.json) {
    process.stdout.write(JSON.stringify({
      date,
      source: 'linkedin-guest',
      location: opts.location,
      sinceDays: opts.sinceDays,
      keywords: opts.keywords,
      pagesFetched: counters.pagesFetched,
      cardsScanned: counters.cardsScanned,
      filteredTitle: counters.filteredTitle,
      filteredTier: counters.filteredTier,
      filteredLocation: counters.filteredLocation,
      filteredAge:counters.filteredAge,
      filteredContent:detailScreen.filteredContent,
      filteredCountryEligibility:detailScreen.filteredCountryEligibility,
      filteredVisa:detailScreen.filteredVisa,
      coverageStatus,
      cappedKeywords:counters.cappedKeywords,
      filteredBlacklist: blacklistResult.filteredBlacklist,
      dupesUrl: counters.dupesUrl,
      dupesCompanyRole: counters.dupesCompanyRole,
      fetchErrors: counters.fetchErrors,
      blockedKeywords: counters.blockedKeywords,
      limitHit,
      postingsKept: offers.length,
      saved,
      offers: offers.map(o => ({
        company: o.company,
        title: o.title,
        url: o.url,
        location: o.location || null,
        postedAt: postedDay(o.postedAt) || null,
        source: o.source,
        linkedinId: o.linkedinId,
        description: o.description || null,
      })),
    }) + '\n');
    return;
  }

  if (!offers.length) {
    log('\nNothing new.');
    return;
  }
  if (opts.dryRun) {
    log('\n(dry run — run without --dry-run to save results)');
    return;
  }
  log('\n→ New postings are in data/scan/found.tsv: a hunt evaluates them (docs/hunt.md).');
}

// Only run main() when invoked directly, not when imported by tests.
if (isMainModule(import.meta.url)) {
  main().catch(err => {
    console.error('Fatal:', err.message);
    process.exit(1);
  });
}
