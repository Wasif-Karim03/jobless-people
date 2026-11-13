# Discovery, application automation and tracking

## Discovery adapters

[JobSpy](https://github.com/speedyapply/JobSpy) is the clearest isolated addition to study. At the pinned source, `scrape_jobs` validates inputs through Pydantic, maps sites to scraper implementations, fans out using a thread pool, combines typed JobPost records into a DataFrame and attaches per-site errors/warnings. LinkedIn uses public listing/detail parsing; Indeed has its own query/filter/record processing. This is source collection, not accepted-job evaluation or submission. [Pinned entry point](https://github.com/speedyapply/JobSpy/blob/68b88d6909a2342ad75fbb945c4204a3a7ed6665/jobspy/__init__.py).

For our system, a Python subprocess could return normalized JSON to the Node discovery layer. Preserve the original URL, source site, collected date, employer/title/location, structured salary/date, description and any per-source failure. Do not lose partial failures by treating an empty DataFrame as a successful “zero jobs” scan. A library's optional annualization is a transformation that should carry provenance, not overwrite raw salary evidence invisibly. Live board acceptance, rate limits, missing descriptions and normalized duplicates still need fixtures and small live reads.

[JobFunnel](https://github.com/PaulMcInnis/JobFunnel) is an archived predecessor-style funnel reference. [JobSpy MCP](https://github.com/borgius/jobspy-mcp-server) changes how an agent invokes discovery, not the truth/coverage of the underlying scraper. [Simplify's new-grad list](https://github.com/SimplifyJobs/New-Grad-Positions) is curated, role-specific discovery data rather than a general search engine. None replaces our employer-API providers or the later legitimacy evaluation.

## Orchestration comparisons

[JobOps](https://github.com/DaKheera47/job-ops) is broader than a scraper: its current repository separates extractor adapters, career-board modules, orchestrator pipeline steps, scoring and per-job Ghostwriter. The inspected orchestrator has explicit cancellation/challenge/retry/progress handling; `score-jobs` calls a dedicated suitability service, and the scorer separates candidate-independent job-fact review from candidate fit. Ghostwriter manages job-scoped context including selected notes/documents/email context rather than one global unbounded chat. [Pinned orchestrator](https://github.com/DaKheera47/job-ops/blob/7fac74fc709aa64ba7b590042757101e39c5ec60/orchestrator/src/server/pipeline/orchestrator.ts), [scorer](https://github.com/DaKheera47/job-ops/blob/7fac74fc709aa64ba7b590042757101e39c5ec60/orchestrator/src/server/services/scorer.ts).

Useful patterns: stage results as contracts; extraction failures distinct from no matches; cancellation scopes; job-fact repair distinct from candidate scoring; selected-context writing with cost/runtime controls. Its web UI and infrastructure are not needed to preserve our native iPhone interface. The inspected [LICENSE](https://github.com/DaKheera47/job-ops/blob/7fac74fc709aa64ba7b590042757101e39c5ec60/LICENSE) contains a Commons Clause condition and names AGPLv3. Treat it as a reference pending component-specific reuse review, not an MIT drop-in.

[JobApply](https://github.com/romit-23/jobapply) presents a smaller explicit graph: search, parsing/scoring, tailoring, document rendering and persistence. Its graph/agent separation makes independent stage testing straightforward. Cover-letter generation emits typed header/opening/body/closing fields; schema correctness is useful but does not independently establish truth. Ledger/workspace patterns are relevant for reproducibility and avoiding redundant tailoring. [Pinned graph](https://github.com/romit-23/jobapply/blob/de37ea55b566d076433d41d84f4f1f186b8c724c/jobapply/graph.py).

[career-ops](https://github.com/career-ops-hq/career-ops) is particularly relevant to provenance: our job-search fork already inherited concepts from this lineage. Compare upstream changes rather than calling existing ideas new discoveries. Its current remote HEAD is not the same as our source revision in `UPSTREAM.json`; this pass did not merge upstream.

[JobSync](https://github.com/Gsync/jobsync), [Dossier](https://github.com/AienTech/dossier) and [HireForge](https://github.com/profitelai/hireforge) provide broader product benchmarks for profile/documents/application records. Their documentation includes local/cloud model options; “self-hosted” does not mean profile content stays local if an external LLM is selected. Product feature claims such as isolation or safe drafting were not security-audited by this survey.

## Application agent comparisons

Current [AIHawk / Jobs Applier AI Agent](https://github.com/feder-cr/Jobs_Applier_AI_Agent) differs materially from older tutorials about a Selenium auto-apply bot. The inspected source uses a model/browser tool interface, structured `finish_form` with ready/blocked plus a submit selector, a separate `submit_and_verify` path, and submitted/unconfirmed/refused/blocked/failed records. Dry run can prepare a form and return before its explicit submit function. Plugin files specialize sites; state uses persisted job/application records. [Pinned apply implementation](https://github.com/feder-cr/Jobs_Applier_AI_Agent/blob/1488dcd824694123a194aa18d6b81a6c556d66c4/src/aihawk/apply.py).

The important idea is distinguishing failure to click from a click whose outcome cannot be confirmed. An ambiguous post-click failure must not become “try Submit again.” The source repeatedly reads outcome evidence instead. This pattern is directly relevant to our pending-submit recovery. However, the existence of a separate submit function is not proof that all agent browser actions are technically incapable of submitting earlier; a full tool-authorization audit is still required. Some answer defaults in its prompt are also more aggressive than our “ask when facts are missing” policy.

[GodsScion's LinkedIn bot](https://github.com/GodsScion/Auto_job_applier_linkedIn) is a large Selenium-oriented, platform-specific flow. It contains login/search/filter/dialog logic, persisted applied IDs, AI prompt helpers, settings and dry-run behavior. Its edge-case handling is worth studying for dialog traversal and recoverability, not copying wholesale. LinkedIn Easy Apply selectors, required questions and application modal behavior differ from direct employer ATS forms. A dry-run flag on a bot is not independent evidence that every possible click path is harmless. [Pinned runtime](https://github.com/GodsScion/Auto_job_applier_linkedIn/blob/e0b2401a7a7b333eab0b518e80be5285c3ee85c5/runAiBot.py).

## Browser frameworks

[Playwright](https://github.com/microsoft/playwright) is already a core dependency. [browser-use](https://github.com/browser-use/browser-use), [Stagehand](https://github.com/browserbase/stagehand) and [Skyvern](https://github.com/Skyvern-AI/skyvern) are alternate agent/workflow abstractions. Their documentation can help identify extraction/action fallback ideas, but they were not source-audited here as submission-control replacements. Skyvern's GitHub license label is AGPL-3.0 at the snapshot.

A useful comparison should run identical fake forms: repeated labels, shadow DOM, iframe login, file upload, consent, new required questions on replay, CAPTCHA handoff, page navigation after submit, uncertain network outcome and Undo. Measure field correctness and unauthorized side effects before speed or completion rate. Keep browser action authorization below the model/framework rather than hoping a prompt chooses correctly.

## What to bring back to our pipeline

- Explicit typed stage results and resumable stage evidence.
- Partial-source failure reporting and source/date normalization without erasing raw values.
- Job-fact corrections separated from profile-based scoring.
- Preparation vs authorized side effect vs confirmed outcome as three states.
- Fixtures for ambiguous submission; screenshot/evidence references bound to a run.
- A small adapter experiment instead of replacing the application, data store or original UI.
