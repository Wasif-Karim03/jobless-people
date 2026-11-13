# Deep discovery verification — 2026-11-11

This supersedes the first-pass chapter 13 where noted. Scope: job discovery and its configuration, source parsing, filtering, pagination, checkpoints, backlog and liveness evidence. No applications were created or submitted, no employer accounts were used, and the original phone design was unchanged.

## Verdict

The search is materially more reliable after repairs, and can produce leads for robotics, computer vision and backend/full-stack review. It is not a complete search of the market or proof of eligibility, interview probability or a job offer. Full-suite tests exercise isolated fictional stores; the live probe is deliberately bounded. Every live posting still needs required/preferred qualification, location, authorization and freshness review before tailoring/applying.

## Defects reproduced and repaired

| Finding | Repair | Evidence |
|---|---|---|
| Actual broad ATS command loaded shared YAML directly, bypassing personal overrides. Earlier pure filter tests missed this command path. | Use the shared/local loader; apply salary, visa and country rules to broad and seed scans. | `reverse-effective-policy.test.mjs` invokes the real command in an isolated root with a stub provider, exercising relevant, irrelevant, salary and sponsorship cases. |
| Reverse checkpoints could resume under changed role/location rules. | Hash canonical effective configuration and candidate country; reject changed and legacy unversioned policies. | Same test file plus existing resume/outage tests. |
| Workday could stop on a stale page containing undated postings despite include-undated mode. | Continue pagination when that mode encounters unknown dates; expose cap/error coverage metadata. | `workday-undated-recall.test.mjs` tests actual provider paging; existing Workday suite also passes. |
| Duplicate backlog rows retained outdated metadata; confirmed expired results could remain from an earlier curated run. | Refresh nonempty metadata by URL, preserve first-found date, record last-seen, prune explicitly excluded URLs. | `discovery-backlog-refresh.test.mjs`. |
| Retained uncertain liveness looked too similar to active confirmation. | Persist check state/time/reason; distinguish active and uncertain in output. Unchecked observations retain prior check evidence rather than claiming a new check. | Backlog tests and full regression suite. |
| Partial/failed/manual sources were hard to distinguish from empty results. | Curated scanner writes `data/scan/sources.latest.json`; include unknown-date/missing-description counts and partial reasons. Dry runs write no report. | `discovery-source-outcomes.test.mjs` includes an actual command with a partial empty provider response. |
| Old Skydio/Aurora Greenhouse mappings returned 404. | Use Aurora's officially embedded Ashby tenant; add a narrow Skydio public SSR adapter, canonical detail URL and scoped prose extraction. Preserve previous failed observations. | Four Skydio parser/detail tests plus fresh public board/detail fetches. |

The found.tsv schema keeps its original eight columns first, adding last_seen, liveness, checked_at and liveness_reason. Consumers must read headers rather than assume exactly eight columns. Source coverage means observations returned by an adapter, not independently verified exhaustive pagination.

## Bounded live evidence

Eight public boards returned 1,178 listings: Intrinsic 19; Skydio 191; Figure 101; Zipline 344; Aurora 84; Waymo 380; Physical Intelligence 46; Dexterity 13. The snapshot yielded 18 unique preliminary filter survivors, including 10 undated Skydio rows. None of these counts is a count of qualified or fully live-verified matches. Raw employer descriptions remain in temporary files outside Git; concise source outcomes are in the personal registry and validation artifact.

The effective registry contains 154 employers: 104 provider-routable and 50 web/manual handoffs. Only eight were live-probed here. Routing does not establish health for the other sources. The 50-case synthetic personal policy corpus passes; 17 intended positive titles fail under the inherited policy. That is regression coverage, not measured market recall.

### Real-posting checks

| Posting | Observed evidence | Review decision |
|---|---|---|
| [Skydio Autonomy Engineer — Deep Learning](https://www.skydio.com/jobs/cc83824e-a1cd-4bc7-9206-7264da9fbd61) | Current SSR detail extracted; degree requirement is graduate-level; publication date unavailable. | Relevant subject matter, but confirmed bachelor's does not demonstrate the stated degree requirement. Do not label a qualified match or fabricate freshness. |
| [Aurora Software Engineer II, Perception](https://jobs.ashbyhq.com/aurora-operations-inc/70b6130c-1207-47bc-8bba-06ad3a1d4154) | Board API confirms listing active; degree requirement has an alternative of bachelor's plus one year of relevant industry software experience; C++/Python and basic 3D tracking appear in requirements. | Conditional review. Assess whether qualifying work meets the experience route and whether C++/tracking depth is evidenced. Do not add overlapping internships into invented full-time tenure. |
| [Amazon Robotics Early Career — 2027](https://www.amazon.jobs/en/jobs/10567489/software-development-engineer-robotics-early-career-2027) | Official page lists bachelor/equivalent, a programming language and CS fundamentals among basic requirements; robotics and internship/project experience are relevant preferences. The displayed basic qualifications do not impose a specific graduation year. | Plausible lead for individual review. Do not reject a May 2026 graduate solely because the title says 2027. Authorization and all application-specific eligibility still need checking. |

These are review examples, not queued applications. Required and preferred qualifications must be distinguished by reading the actual posting, not an unvalidated universal keyword parser.

## Remaining limits

- Fifty configured employer sites require explicit web/manual work, including major technology employers. A successful curated scan must still report those handoffs.
- This was not a full live sweep of 154 employers, reverse directories, LinkedIn or every source adapter. Anti-bot, provider schema changes and hidden pagination remain possible.
- Broad reverse discovery does not generally enrich every provider's missing description. Unknown content cannot establish eligibility; review detail pages before action.
- Company/title dedup can conflate distinct requisitions; URL refresh does not solve cross-requisition identity. No unbounded enrichment or indiscriminate scraping was added.
- Unknown dates and liveness remain explicit uncertainties. An old saved liveness check is historical evidence, not a permanent active guarantee.
- Final pipeline PDF compilation remains untested without a LaTeX compiler. Companion pairing/configuration and a new physical-phone end-to-end hunt were not exercised in this pass. Existing reviewed personal PDFs remain separate from pipeline rendering.
- No hiring outcome can be inferred from software tests. Suitable vacancies, authorization, truthful evidence, application quality and interview performance remain material.

## Reproduce

```sh
node jobs/tests/run.mjs
python3 personal/owner/install_pipeline.py --check
node personal/owner/verify_pipeline.mjs
node personal/owner/search/verify.mjs
node personal/owner/search/probe.mjs --live
# Pass the temporary JSON path printed by the probe:
node personal/owner/search/verify.mjs --observations /path/to/probe.json
python3 personal/owner/validate_resumes.py
python3 tools/index_pipeline.py
python3 tools/validate_pipeline.py
```

Use Node on PATH. Live probe reads public boards only; its raw files are not application-store records. Final results: full Jobs suite **2,173 passed, 0 failed**; personal policy corpus **50 cases passed**; pinned runtime matches approved baseline; three pipeline TeX/fact checks pass; personal one-page PDF/DOCX checks and original-file checksums pass; inventory reports 349 indexed files, no broken links or stale source fingerprints. Private-term scan reports expected authorized personal-document and existing shared-word hits; it is not a zero-hit scan.
