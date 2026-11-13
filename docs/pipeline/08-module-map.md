# Module responsibility map

Use the [full module index](module-index.md) for all indexed files and [symbols](symbols.md) for declarations/lines. This chapter supplies the semantic map: which module to investigate for a behavior and which contracts it shares. Large entry points are detailed in chapters 02–07.

## Discovery utilities

| Module | Responsibility / technique |
|---|---|
| `lib/scan/portals` | YAML base/local deep-map merge; lists replace |
| `lib/hunt/title-keywords` | Shared keyword extraction/matching helpers; avoids scanner/provider title policy drift |
| `lib/hunt/classify-tier` | Rule-based seniority labels; separate from posting-to-CV fit |
| `lib/hunt/role-matcher` | Fuzzy role identity used when comparing applications/known positions |
| `lib/hunt/url-key` | Stable posting URL normalization |
| `lib/hunt/fingerprint-core` | Description normalization, shingled SimHash, Hamming comparison and cross-company flags |
| `lib/hunt/liveness-core` | Pure status/text/redirect/apply-control verdict |
| `lib/hunt/liveness-api` | Structured ATS checks when recognizable |
| `lib/hunt/liveness-browser` | Browser observations and URL/security validation/fallbacks |
| `lib/hunt/portal-health-lock` | Concurrency/cleanup protection around shared portal-health output |
| `providers/_registry` | Validated plugin loading and deterministic routing |
| `providers/_types.js` | Provider/listing shape documentation (not runtime schema enforcement by itself) |
| `providers/_http` | Fetch body/timeouts/redirect/retry/error helpers |
| `providers/_dns-cache`, `_ip-guard` | Scoped DNS cache and public-address checks for provider traffic |
| `providers/_profile-keywords`, `_config-utils` | Provider query/config keyword planning |
| `providers/_html-to-text`, `_html-entities` | Convert listing HTML/entities to usable text, preserving legitimate characters |
| `scripts/scan/scan` | Main provider/filter/dedup/output coordinator |
| `scripts/scan/scan-ats-full` | Wider public ATS directory sweep, cache/resume/limits and seed integration |
| `scripts/scan/linkedin-guest-scan` | Public guest search and optional detail fetch; throttled sequential retrieval |
| `scripts/scan/browser-extract` | Standalone posting/listing extraction from rendered pages |
| `scripts/scan/check-liveness` | CLI wrapper for active/expired/uncertain checks |
| `scripts/scan/detect-reposts` | History-based recurring company/role signal |
| `scripts/scan/verify-portals` | Resolve/validate ATS tenant slugs; distinguish wrong slug from live-empty board |
| `scripts/scan/seeds/vc-portfolios` | Employer/ATS seed acquisition and normalization, not accepted jobs |

Provider-by-provider behavior is in [discovery](02-discovery.md). Old references to providers absent from the directory should not be treated as support claims.

## Store and projections

| Module | Responsibility / invariant |
|---|---|
| `lib/root` | One root/path map and local dates |
| `lib/profile` | Cached profile YAML reader and display school helper |
| `lib/store/atomic` | Temp/rename writes and platform retry behavior |
| `lib/store/lock` | Ownership-aware cross-process directory locks and stale recovery |
| `lib/store/counter` | Sequential allocation under caller's store lock |
| `lib/store/job` | Job enumeration/read/hash/write and RFC 7386 merge patch |
| `lib/store/validate` | Field, status, date, history and file-flag validation |
| `lib/store/write` | Reentrant store mutation boundary; run/grant/status writers |
| `lib/store/stamp` | Change stamp and numbering epoch |
| `lib/store/memory` | Known job identity/outcomes across active/archive/memory |
| `lib/store/archive` | Retention plan and application of archive/delete with memory |
| `lib/store/archive-board` | Passive legacy board-stage reader; no active export |
| `lib/store/people` | Retained contact identity/merge/check metadata and job links |
| `lib/store/check` | Integrity/owned-file/link diagnostics; not a browser-state verifier |
| `lib/store/view` | Regenerate human-readable application view from folders |
| `lib/view/machine-summary` | YAML report contract, lenient reads and strict add checks |
| `lib/view/report-fields` | Human report header/section extraction |
| `lib/view/ready-rows` | Combines metadata/report for ready/deck presentation |
| `lib/view/score`, `odds` | Normalize/display report score and qualitative odds; no predictive model |
| `lib/view/dates`, `present` | Date/label/presentation formatting |
| `bin/job` | Command verbs around that write/read API, including retained legacy person commands |

Do not confuse `lib/store/job.readJob(root,n)` (metadata) with `lib/jobs/store.readJob(num,root)` (application run). The same name with reversed argument order is a significant maintenance trap.

## Application data vs browser implementation

`lib/jobs/` mostly answers **what is true and what the phone should see**. `lib/apply/` mostly answers **what the browser/form/run can do or record**. The boundary is useful but not absolute: some library reads create support keys, and both layers use shared store writers.

| `lib/jobs` module | Responsibility |
|---|---|
| `store` | Run-path/shared JSON helpers, morrow metadata, steps, asks, notes and HMAC grants |
| `acts` | Deterministic act handlers; owner-key checks; calls saved-answer/closed/status helpers |
| `list` | Deck admission and state precedence, report metadata, work overlay, robot link, new-rule targets |
| `sheet` | UI sheet shape: unsure/fixed/was/owner/went/steps/notes |
| `submit` | Submission/refusal/pending settlement, answer comparison and warm-form helpers |
| `closed` | Cached closed decisions, put-back override, bounded rechecking and due timestamps |
| `your-answers` | Locked global answers/rules, remember/edit/delete/restore/tidy/untidy and rule impact |
| `site` | Display name from URL/ATS |
| `people` | Retained legacy contacts/finding state; not exposed by current phone navigation |

| `lib/apply` module | Responsibility |
|---|---|
| `jobs` | Convert store record into browser job view, resolve number, ATS/form URL/duplicate helpers |
| `browser` | Dedicated Chrome profiles, CDP startup/attach/detach, live-view start and frozen-tab recovery |
| `brief` | Selected profile/answers/rules/job history/files as agent input; optional approved CV |
| `scan` | DOM/shadow/ARIA/control/option observation and page reading |
| `fill` | Browser setters, custom options/dates/file upload and readback validation |
| `press` | Forward-step controls, submit classification and page-change signatures |
| `sites` | ATS-specific selectors/form frames, next controls and page outcome heuristics |
| `record` | Agent page snapshots, rerecord/update, aggregate final fill and stop events |
| `replay` | Match/repopulate recorded pages under reviewed answers; stop on drift |
| `sheet` | Pure run → stage/blocker/questions/hash projection |
| `answers` | Profile/learned answer loading, normalized questions and option/band utilities; not the new agent's semantic reasoning engine |
| `kept` | Per-job answer source/time/owner wording, near-label adoption, flags and run writes |
| `upload` | Real-path-constrained per-job candidate-named PDF copies |
| `mail-wait` | Filesystem request/response bridge to companion mail reader |
| `robot` | Observe/wait for human challenge states |
| `phone` | Private-LAN eligibility, per-job keyed robot view links and ask-window lifetime |

`view.mjs` serves local browser tab images/controls and the keyed LAN phone view. It is separate from the encrypted Cloudflare relay. A successful relay connection does not establish the phone can reach this local HTTP view; Wi-Fi/LAN addressing and session state are separate dependencies.

## Document and common helpers

| Module | Responsibility |
|---|---|
| `scripts/cv/build-cv-latex` | JSON-to-template CV renderer |
| `scripts/cv/generate-latex` | TeX validation, engine compilation, errors/page count |
| `scripts/cv/generate-pdf` | Sandboxed-ish JS-disabled/no-network HTML letter print path (not an OS sandbox) |
| `scripts/cv/verify-cv-facts` | Source/allowlist/forbidden-phrase claim checks, coverage warnings and CLI |
| `scripts/cv/verify-ats` | Advisory ATS structure/keyword checks |
| `lib/cv/cv-templates` | Template discovery/resolution, packs and collision checks |
| `lib/cv/cv-sections-core` | Section substitution helpers |
| `lib/cv/latex-escape`, `track-tags` | TeX-safe text and approved bullet tag vocabulary |
| `lib/cv/theme-style` | Profile-driven document style tokens/CSS |
| `lib/shared/names`, `ascii-fold` | Normalization used by several identity/text paths; Unicode matters |
| `lib/shared/local-today` | Local posting/day/date conventions |
| `lib/shared/cli-flags`, `is-main-module` | Flag validation and CLI-vs-import boundaries |
| `lib/shared/user-agent` | Shared network user-agent strings |
| `scripts/onboard/check` | Personal-layer readiness and consistency diagnostics |
| `scripts/onboard/private-scan` | Private-term detection for content to publish/commit |

Template/config/mode files are executable policy inputs in the broader sense: agents and renderers read them. A change there can alter actual applications without changing the browser code.

## Mac and iPhone internals

Mac function groups and detailed execution are in [Mac chapter](06-mac.md). Use AST-scoped `Companion.*`, `Link.*`, `Reader.*`, `RootWrites.*`, `PieceRuns.*` symbols rather than guessing by similarly named helpers. Crypto/WebSocket framing, mail parsing, shell classification and launcher/install code are independent support layers, not all worker logic.

Phone design directories `Tokens`, `Design`, `Scenes`, `Shared` and `Resources` provide typography, drawing, paint assets, geometry/motion/keyboard/focus/haptics. `Sun` provides time/location math and shipped zone tables for automatic appearance; no personal location request was added in the shell. `Jobs` is the original functional UI. SwiftData/cache/wire models are separate from these views. `SampleJobs*` and debug preview support use fictional data and are not production discovery.
