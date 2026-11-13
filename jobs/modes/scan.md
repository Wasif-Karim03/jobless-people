# Scan

Find new postings and hand them to a hunt (`docs/hunt.md`). The scripts do the work. You run them, read the result and report. Read `modes/_shared.md` first.

A scan does not evaluate or create application records: `data/scan/found.tsv` is the persistent unresolved discovery backlog. Never write it by hand.

## What the scripts read

`config/portals.yml`: `tracked_companies` (each with a `careers_url`, and a local `parser` or an `api`), `job_boards`, `title_filter` (positive, negative, seniority boost), `location_filter`, `skip_tiers`, `max_posting_age_days`, `search_queries`. Do not read it or `data/scan/history.tsv` into context; the scripts load them. Do not edit `config/`: tell the person which change you would make.

## Run

1. `node scripts/scan/scan.mjs`: zero tokens. Local parsers and supported public ATS APIs (including Greenhouse, Ashby, Lever and Workday), plus configured job boards. It filters by title, location, posting age and content, skips what the store knows (a job, the archive or the memory, by URL, apply link, or company and role), and merges into the locked persistent `found.tsv` backlog. It prints counts for each filter.
   - `--dry-run` writes nothing. `--company <name>` scans one. `--since <days>` or `--posted-after` / `--posted-before <YYYY-MM-DD>` bound the posting date; set `--since` a little wider than the scan interval. `--verify` opens each new URL in a browser and drops the expired (`--throttle[=ms]` spaces the checks, `--headed-fallback` retries a bot wall in a visible browser). `--include-blacklisted` lets blacklisted companies through, annotated. `--help` lists the rest.
2. Optional, after step 1 (they add to the same file; a later `scan.mjs` preserves unresolved earlier rows):
   - `node scripts/scan/scan-ats-full.mjs`: a broad sweep of public ATS company directories, for employers they do not track. Weekly at most. Always pass `--limit` (about 300 per ATS): uncapped it rate-limits and takes hours. `--since <days>` (default 3), `--ats greenhouse,workday`, `--liveness`, `--resume`, `--dry-run`.
   - `node scripts/scan/linkedin-guest-scan.mjs`: LinkedIn's public guest search, no login. `--location`, `--since-days` (default 5), `--keywords "a,b"`, `--limit` (default 100), `--with-jd` (slow), `--dry-run`, `--json`. It is sequential with a jittered gap; a 429 or 999 answer ends that keyword cleanly.
3. Read `data/scan/found.tsv` (`url found company title location posted source note`). Each row is a posting the store does not know. Copy any scanner warning in `note` (a cross-listing: the same posting under an agency and the employer) into what you hand on. Apply through one channel only.

## Gaps the scripts cannot see

- A company with no parser or API: `node scripts/scan/browser-extract.mjs <careers_url> --mode listing` prints `{url, jobs:[{title, url}]}`. Apply the `title_filter` by hand. Do not repeat a company whose parser succeeded.
- A careers page can paginate or lazy-load. Never conclude a role is not posted from a snapshot or a summary. Use the ATS API when there is one.
- Discovery by search: run the enabled `search_queries` with WebSearch. Every hit is unverified, because a search index lags the live board. Check liveness (`node scripts/scan/check-liveness.mjs <url> …`, or `--file urls.txt`; exit 0 only if all are active) before it goes anywhere. Pass hits to the hunt as bare URLs. Do not put them in `found.tsv`.

## Reposts

`node scripts/scan/detect-reposts.mjs --summary` (JSON without `--summary`; `--window <days>`, `--min-span <days>`) flags a company and role seen again under a new URL on a later scan. Reposting is a ghost-job signal for Block G. Run it when `history.tsv` spans weeks.

## Report

Tell the person: new rows, how many each source gave, what each filter dropped (the script prints it), what you checked by hand, and what failed. The hunt takes the rows from there: it splits them into batches and starts one `modes/evaluate-worker.md` agent per batch.

## Effective policy and evidence

Read the effective shared/local portal policy before a hunt; `profile.scan.queries` alone does not alter ATS title filters. Keep national eligibility separate from preferred metros. A keyword hit, unknown date/location, or absent sponsorship statement is not a verified match. Copy rate-limit/cap/partial-source warnings into the hunt handoff; never report them as no vacancies. LinkedIn detail rules are reapplied after optional JD fetches. Do not resume an old reverse-scan checkpoint under a changed role/location policy: compatibility now requires the effective shared/local policy and candidate-country hash; legacy unversioned checkpoints are rejected. Start a fresh scan when that policy changes.

Curated scans write `data/scan/sources.latest.json` with per-source outcomes. Report partial/error/handoff counts along with retained rows. Backlog repeats refresh metadata while retaining first-found dates; liveness includes checked time and reason. Unknown liveness is not an active confirmation.
