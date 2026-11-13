# Configuration and discovery

## Personal inputs and precedence

[Onboard mode](../../jobs/modes/onboard.md) interviews the person and writes their local layer. It is a guided agent workflow, not a phone wizard. The examples are shapes, not approved personal facts.

| Input | Reader / use | Important boundary |
|---|---|---|
| `config/profile.yml` | `lib/profile.mjs`, scanner helpers, document tools, application brief | Identity/contact, work rights, compensation, search/scoring/render settings; local ignored file |
| `modes/_profile.md` | Evaluation and writing agents | Personal policy overrides shared mode defaults, never creates facts |
| `cv.md`, optional `article-digest.md` | Evaluation, resume, fact checker, application CV brief | Approved evidence; digest wins on a project's metrics per shared instructions |
| optional `voice-dna.md` | Writing agent | Voice/style source, not experience evidence |
| `config/cv-facts.json` | Fact checker | Allowed/forbidden/warning configuration; missing configuration falls back to example policy |
| `config/portals.yml` | Scanner, provider health, broad scans | Shared employer/board list and deterministic filters |
| `config/portals.local.yml` | `loadPortals()` | Maps merge recursively; lists/scalars replace shared values, not append |
| `data/scan/blacklist.md` | Scanner and evaluator | Explicit exclusion decision; override is separate from score |
| `data/private-terms.txt` | Private scan | Pre-publication check, not runtime secret isolation |

`readProfile` caches parsed YAML per file with `mtime:size`; absent profile returns `{}`. Other tools have their own profile readers. Malformed/missing inputs are not uniformly fatal across every stage. Readiness checks must therefore precede a real hunt. Shared `portals.yml` contains inherited role/geography/seniority preferences; do not assume they are the user's choices.

## Scanner execution

[scan.mjs](../../jobs/scripts/scan/scan.mjs), particularly `main`, constructs filters and provider targets, then executes provider fetch tasks with concurrency 10. The public scan uses no LLM. Cost moves into later evaluation and any agent/browser fallback.

Provider selection is deterministic: explicit `provider` wins; a configured local parser is preferred; otherwise providers' `detect` functions run in alphabetical module-load order. Malformed/duplicate/import-failing plugins are logged and skipped. A local parser failure can fall back to a detected public API. Unhandled portals become a handoff, not proof that no jobs exist.

For each fetched listing, the code applies:

1. Trust enrichment (annotation, never a drop).
2. Company blacklist, unless explicitly included and annotated.
3. Title positives/negatives, then configured seniority tiers.
4. Location, posting age, absolute/relative date window, salary overlap.
5. Description/content, country eligibility and visa filters.
6. Known normalized URL and canonical company/role dedup.
7. Reapplication cooldown.
8. Mark URL/company-role seen within this scan.
9. Optional provider detail enrichment for survivors; recheck location/age/date/salary/content/country/visa.
10. Optional sequential browser liveness verification and opt-in rediscovery.
11. JD fingerprint comparison against recent history, then output/history/health writes.

Update November 11: accepted intra-run identities are now committed after enrichment/re-filtering, with a synchronous duplicate recheck after awaited detail requests. Regression fixtures establish that rejected details do not suppress later eligible listings and concurrent accepted duplicates still collapse.

## Filtering techniques

- Title filters use explicit keyword matching conventions, including whole-word forms; role matching and seniority classification are separate helpers. A keyword hit is not CV fit.
- Location has allow/block/always-allow logic; always-allow can rescue a multi-location posting. Remote-title detection rejects negated remote wording and domain compounds such as remote sensing. Missing structured location generally passes rather than fabricating certainty.
- Date bounds combine posting age, `--since` and absolute windows. Providers can stop paging early using the effective bound; date uncertainty is deliberately handled conservatively by scanner filters. Evaluation is stricter and ordinarily declines undated jobs without remembering them.
- Salary filtering uses overlap of annual structured ranges. It does not infer missing salaries or convert currencies. Known currency mismatch rejects; missing salary passes.
- Content/country/visa checks only know descriptions a provider supplies or enrichment retrieves. Missing description can pass, except configurations such as required sponsorship mention. This is a recall/precision tradeoff, not verification of work eligibility.
- Trust score (0–100) is heuristic URL/domain evidence. Disabled/absent trust filtering returns 100/high by default. That default means **not checked**, not that a company was researched.

## Provider adapters currently present

All normalize differing source formats into listings the scanner can filter; support in old docs is broader than the actual directory.

| Provider | Technique and notable limitation |
|---|---|
| Greenhouse | Public boards JSON with content; description conversion and office lookup compensate for work-model-only locations |
| Ashby | Public posting API; compensation parsing; latency/retry handling is material |
| Lever | Public postings API, including EU host; plain descriptions and structured categories |
| Workday | Paginated CXS POST; title-search planning and early-stop logic; survivor detail GET enriches real date/location/body |
| Oracle Cloud | Public Fusion Recruiting requisition API; site/tenant discovery, pagination and URL construction |
| SmartRecruiters | Paginated public postings with optional detail reads for descriptions |
| Rippling | Public per-tenant ATS board API |
| JibeApply | Same-host `/api/jobs` JSON, including branded deployments and pagination |
| iCIMS | Public HTML search-page parsing; a separate `enrichDate` method exists, while generic scanner enrichment checks `enrich`—do not assume dates are enriched by that generic path |
| Jobvite | Public XML feed; tenant slug/EID resolution and distinct empty-board vs retired-tenant handling |
| SuccessFactors | Recruiting Marketing career-site mechanisms, locales, tile HTML / CSB job data and dates |
| local-parser | Executes an approved interpreter or in-project parser file; checks command/path constraints; this is local code execution, not a generic remote scraping service |
| 4dayweek | Public paginated JSON, expiry/location normalization and epoch-second date conversion |
| Hacker News | Finds monthly Who Is Hiring thread through Algolia, reads thread/comments, parses unstructured hiring text |
| Himalayas | Public remote-job JSON feed; descriptions and pagination/feed limits depend on response |
| Jobicy | Public remote-job JSON feed |
| RemoteOK | Public JSON array; skips metadata entry and repairs known mojibake |
| Remotive | Public board-wide remote-job JSON; local title filtering rather than narrow API search |
| Working Nomads | Public JSON remote-job feed |
| The Muse | Paginated public JSON, sequential page aggregation and normalization |
| NoDesk | RSS/XML parsing with entity decoding |
| We Work Remotely | RSS/XML parsing with entity decoding |
| Y Combinator startups (`scripts/scan/startup-sources-scan.mjs --source yc`) | Every hiring YC company (public yc-oss directory mirror) → its public `ycombinator.com/companies/<slug>/jobs` page, parsed from the embedded `data-page` JSON. Records batch, team size, minimum experience, visa and salary in the note. Dates are **approximate** (YC shows only relative “last active”). Startup engineering titles (Founding/Product Engineer) pass only with a stated experience requirement within the limit. Stops with partial coverage on HTTP 429/403 |
| Simplify New-Grad-Positions (`--source simplify`) | Public GitHub dataset linking employers' own postings. Active, visible, in-window rows only; doctorate-only roles dropped; tracking parameters stripped. Its sponsorship field is not used |

No provider was contacted in this review. A provider's presence or fixture coverage does not prove its live endpoint is currently healthy. See [provider modules](../../jobs/providers) and the generated index.

## Transport, dedup and liveness

`providers/_http.mjs` shares timeout/body-consumption handling, bounded/manual redirect following, status/error classification and retry helpers. `_ip-guard` and `_dns-cache` scope public-address checks to provider traffic, including DNS resolution; local CDP use must continue to work outside that scope. These protections are path-specific, not a blanket sandbox over all browser traffic.

Dedup is layered:

- `url-key`: HTTP/HTTPS folding, host normalization, tracking-parameter stripping, sorted functional queries and fragments/trailing-slash handling.
- Scanner canonical company/role keys: company aliases, Unicode-aware names and selected trailing role/location tags.
- Store memory and archive: suppress jobs already evaluated/applied/forgotten, not only current folders.
- Reapplication windows: configured company/date/role buckets.
- JD SimHash: normalized descriptions of at least 200 characters and at least three tokens; SHA-1-derived 64-bit weights over 3-token shingles; Hamming similarity, default 0.92 and 90-day history, compares different company keys. An annotation of possible cross-listing, not proof of fraud or a guaranteed duplicate.
- `detect-reposts`: recurrence over scan history, separate from exact URL dedup.

`liveness-core` classifies **active / expired / uncertain** using status, normalized multilingual closure text, content and apply controls. 404/410 are expired; anti-bot/rate-limit/server-error pages are uncertain. Losing a job identifier on redirect cannot be treated as successful verification merely because a generic careers page has Apply buttons. `liveness-api` and `liveness-browser` supply observations; browser-extract handles actual posting text.

## Output persistence: a doc/code mismatch

`appendToFound` takes its own pipeline lock, combines **existing rows followed by newly fetched rows**, removes known URLs and duplicates, and atomically rewrites the file. Therefore `found.tsv` is a persistent unresolved discovery backlog, not just the latest scan's output. Repeated URL observations now refresh nonempty metadata, preserve the original first-found date, and update last_seen. Actual liveness checks carry state, timestamp and reason; an unchecked observation preserves the previous check. Explicitly expired/dropped/invalid URLs are pruned. This differs from prose implying it is simply replaced with the latest results.

`history.tsv` is a separate locked history/fingerprint source, not the primary known-job store. `loadDedupSnapshot` reads current job/archive/memory rows and recent fingerprint history. Old comments about historical expiration permanently suppressing URLs should be checked against this implementation before relying on them.

Additional paths: `scan-ats-full` broadens employer discovery with directory/cache/resume behavior; LinkedIn guest scan uses sequential public requests and stops cleanly on throttling; `verify-portals` probes configured sources; `seeds/vc-portfolios` suggests additional employer/ATS entries. These supplement the hunt; none makes a phone application automatically.

## Role-specific discovery audit update

See [discovery readiness and changes](13-discovery-readiness.md). The owner-specific portal overlay now replaces inherited analytics criteria, includes target-role aliases and nationwide US rescues, and preserves existing employers while adding verified sources/handoffs. LinkedIn independently checks age and rechecks configured description rules after optional retrieval. Source completeness, actual fit and posting-level liveness remain separate assessments.
