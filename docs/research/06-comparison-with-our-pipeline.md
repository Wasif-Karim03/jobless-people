# Where researched projects improve on our current pipeline

Compared 2026-11-09 against the local Jobless People implementation and the pinned external revisions in [source-index.md](source-index.md). This is a code/design comparison, not a head-to-head live performance benchmark. “Advantage” below means a specific implementation capability or workflow structure, not proven higher interview rates, better prose or more successful submissions. Documentation-only candidates are explicitly identified.

## Overall assessment

Our system already spans discovery, evidence-based evaluation, tailored documents, form preparation, owner review on an iPhone, submission and recovery on a Mac. Most researched projects cover fewer of those boundaries. The strongest opportunities are targeted: enforce writing revisions, make quality checks attributable to exact artifacts, turn style instructions into inspectable findings, improve structured personal evidence, and supplement discovery coverage. No reviewed project justifies replacing the original frontend or the whole pipeline.

## 1. Discovery: JobSpy adds board breadth; our ATS/filtering work remains valuable

**Our implementation:** [scanner](../../jobs/scripts/scan/scan.mjs), [providers](../../jobs/providers), [discovery notes](../pipeline/02-discovery.md). We have employer-ATS adapters, remote feeds, deterministic filters, URL/company-role memory, reapplication rules, description fingerprints and active/expired/uncertain liveness. LinkedIn guest discovery also exists. We are not starting from a single-source scraper.

**External advantage:** [JobSpy dossier](dossiers/speedyapply-jobspy.md). A common typed interface and concurrent site dispatch make multi-board queries and normalized tabular output convenient. Its Indeed/LinkedIn paths offer additional coverage relative to our primarily employer/ATS-oriented scan. Per-site error/warning metadata is useful at the adapter boundary.

**Specific improvement:** Add a supplemental adapter that returns raw and normalized fields plus source errors to our existing store path. Keep our eligibility, dedup and liveness stages. Do not replace them with a DataFrame. Compare incremental unique, live, relevant vacancies and failure visibility on identical searches. More results alone is not improvement.

**Separate local gaps:** Backlog duplicates can keep old metadata; in-run dedup happens before detail enrichment rejection. JobSpy does not automatically solve either issue. Those need local fixtures/repairs.

## 2. Fit scoring: Resume Matcher is easier to inspect numerically

**Our implementation:** [evaluate mode](../../jobs/modes/evaluate.md) maps requirements to CV evidence and covers level, compensation, culture, legitimacy and strategy. Its final 1–5 assessment is holistic agent judgment; [Machine Summary validation](../../jobs/lib/view/machine-summary.mjs) checks structure/ranges rather than correctness.

**External advantage:** [Resume Matcher dossier](dossiers/srbhr-resume-matcher.md). Its deterministic component breakdown makes it easier to explain why a document's keyword/skills/title/section/date score changed and to reproduce that calculation. [JobOps dossier](dossiers/dakheera47-job-ops.md) offers a useful explicit split between job-fact review and candidate suitability.

**Specific improvement:** Keep our contextual requirement-to-evidence evaluation and add a separate reproducible coverage diagnostic with missing/unknown evidence. Record rubric/input version and reasons. Do not replace holistic fit with keyword score or label it an interview probability. A truthful old title must not be changed just to improve title match.

**Confidence:** Better score observability is supported by reviewed code. Better hiring outcomes are unmeasured. Our company/risk evaluation covers considerations the narrow ATS metric does not.

## 3. Resume revisions: Resume Matcher has the clearest implementation advantage

**Our implementation:** [resume mode](../../jobs/modes/resume.md) directs source-grounded tailoring; [verify-cv-facts](../../jobs/scripts/cv/verify-cv-facts.mjs) checks generated claims against approved source text/allowlists, including unsupported metrics, selected fact classes, forbidden phrases and coverage warnings. It already catches invented information; describing us as having no fact checking would be wrong.

**External advantage:** Resume Matcher's [reviewed writing loop](dossiers/srbhr-resume-matcher.md) operates on individual writing units, combines code findings with a critic, requests bounded replacement diffs and rejects a replacement when its before/after fact check fails. It explicitly checks added and dropped numbers/terms/known skills during an edit.

**Specific gap:** Our checker primarily asks whether generated claims have source support. It is not an obligatory before/after preservation wrapper around every edit. Our filing/build sequence does not centrally require a successful check record tied to the exact final artifact. An agent can follow the sequence imperfectly, or a later edit can make an earlier check stale.

**Specific improvement:** Add per-edit diff validation and a final validation manifest bound to input/document digests. Keep legitimate tailoring omissions possible: a concise resume should not be forced to repeat every metric in the master CV. Preservation requirements should apply to an edited claim's meaning, not mandate copying the entire source. Both systems still need ownership/negation/qualification review.

## 4. Cover letters: structured evidence organization, not a missing basic technique

**Our implementation:** [letter workflow](../../jobs/modes/resume.md) already uses a story bank in `_profile.md`, voice samples, a sourced team/product hook, a competitor swap test, explicit `NO HOOK`, text approval before rendering and comparison against five recent letters for repeated eight-word sequences. These are sophisticated instructions, not absent features.

**External advantage:** [Job Application Toolkit](dossiers/mcmespinaa-job-application-toolkit.md) makes experience and voice separate reusable template artifacts. [resume-tailor](dossiers/waaangjl-resume-tailor.md) illustrates tagged story selection and examples. Their advantage is clearer organization and reusable selection inputs; source review does not establish they write better letters than us.

**Specific improvement:** Promote our embedded story bank into a structured approved experience bank with IDs, roles/themes, evidence, permitted claims and approval date. Save the selected story IDs and hook source with each letter. Make repetition/provenance checks executable rather than only requested by instructions.

**Important correction to the broad landscape notes:** We need stronger structure/enforcement around existing voice/story techniques; we do not need to invent them from scratch. Personal source files being absent in this checkout is a setup gap, not proof that the technique is absent.

## 5. Less generic writing: lint tools give findings our prose rules do not consistently produce

**Our implementation:** [_writing.md](../../jobs/modes/_writing.md) already covers personal voice, genre, banned filler, repeated openings, true keywords and no invented detail. Fact configuration also supports warning/forbidden phrases. This is more than a generic “write naturally” prompt.

**External advantage:** [write-good](dossiers/btford-write-good.md), selected [Vale rules](dossiers/tbhb-vale-ai-tells.md) and [avoid-ai-writing](dossiers/conorbronsdon-avoid-ai-writing.md) offer deterministic, located findings or explicit gate outputs. [plain-prose](dossiers/dripips-plain-prose.md) illustrates contextual exceptions. Their concrete advantage is inspectability and repeatability, not reliable AI-authorship detection.

**Specific improvement:** Encode a small genre-aware subset of our existing policy into local findings: phrase/location/reason/severity, with explicit exceptions. Keep applicant voice ahead of blanket bans. Our policy itself is rigid in places; automatically importing another rigid preset would compound that. The reviewed Vale dash rule even flags en dashes used legitimately in resume dates.

**No advantage established:** The tested [humanizer helper](fact-preservation-probe.json) checks only dropped hard tokens and allows additions. It is not a stronger replacement for our existing source-aware fact checker. Prompt-only humanizers add editorial references, not guaranteed factual safety or human origin.

## 6. PDF quality: richer result models; renderer superiority needs actual output tests

**Our implementation:** Typed resume JSON is rendered through [build-cv-latex](../../jobs/scripts/cv/build-cv-latex.mjs) and [generate-latex](../../jobs/scripts/cv/generate-latex.mjs); letters use Chromium. [verify-ats](../../jobs/scripts/cv/verify-ats.mjs) audits HTML/TeX source structure and keyword coverage. Source text/layout checks cannot prove that compiled PDF text order, glyphs or links survived rendering.

**External advantage:** [Reactive Resume's selected PDF scoring code](dossiers/reactive-resume-reactive-resume.md) represents parseability/layout/sections/contact/dates separately, tracks skipped checks and caps totals for blockers. That is a useful result contract. Only selected scoring/schema paths were reviewed; this pass did not verify every PDF extractor/check implementation. [OpenResume](dossiers/xitanggg-open-resume.md) supplies an actual coordinate/section-based PDF parser, within its single-column English scope.

[RenderCV](dossiers/rendercv-rendercv.md) offers typed CV models and a current Typst rendering path. It is a credible alternate renderer, but we have not demonstrated better output, fewer environment failures or faster builds on our documents.

**Specific improvement:** Extract text from the final PDF and compare expected claims/order/contact links; report unsupported/skipped checks explicitly. Evaluate a RenderCV adapter separately against our existing LaTeX output. Do not change the design or renderer on the strength of screenshots.

## 7. Workflow orchestration: clearer stage contracts in JobApply/JobOps

**Our implementation:** A mature CLI/store and companion coordinate work, while discovery/evaluation/document policy spans scripts and agent modes. Store locking, epochs, durable phone actions and run metadata are already meaningful foundations.

**External advantage:** [JobApply](dossiers/romit-23-jobapply.md) expresses search/parse/score/tailor/render/persist as explicit graph stages. JobOps exposes pipeline progress, cancellation and stage services. This makes stage inputs/results and failure locations easier to inspect than an agent instruction sequence.

**Specific improvement:** Introduce explicit stage records around our existing commands: input versions, output artifacts, success/blocked/failed state, validation evidence and resume point. A graph framework is optional. It does not itself create crash-safe transactions across website effects and filesystem records.

## 8. Browser submission: AIHawk is a reference, not an established winner

**Our implementation:** [application engine notes](../pipeline/05-application-engine.md) cover form scanning/fill/readback/replay, saved answers, owner asks, phone review/Send, grants and pending/unclear outcomes. We already distinguish uncertain submission and have learned site guidance. Raw browser action enforcement and full artifact binding still have documented gaps.

**External comparison:** [AIHawk](dossiers/feder-cr-jobs-applier-ai-agent.md) explicitly separates its preparation result and submit/verification path and keeps clicked-but-unconfirmed outcomes distinct. This is a useful, compact reference for implementing reconciliation. It does not prove a capability wholly missing in our system, and its raw preparation-tool boundary was not comprehensively audited either.

**Specific improvement:** Harden our existing authorization and evidence path: authenticate/revalidate the reviewed snapshot, include document bytes, handle cancellation races and reconcile a possible submit before retrying. Do not claim switching browser-agent frameworks solves this. GodsScion's Easy Apply support is a different platform workflow; it is not demonstrated superiority on our employer ATS forms.

## 9. Contacts: broader capability elsewhere, intentionally outside this app

Our current phone/Mac workflow excludes contact discovery/outreach. Retained legacy people helpers do not make it an active product feature. [fire-enrich](dossiers/firecrawl-fire-enrich.md) provides email-seeded, source-linked enrichment; [LinkedIn MCP](dossiers/eliasbiondo-linkedin-mcp-server.md) provides authenticated people-search paths; [con.cli](dossiers/menicosia-con-cli.md) shows identity/provider error handling.

Those tools do more in this category because it is their purpose. This is not a defect to fix in an application-only product. If separately scoped later, identity/current-employer ambiguity and provenance must be evaluated before any enrichment or messaging. No evidence supports automatically treating their results as qualified hiring contacts.

## 10. Setup: our current readiness is the immediate practical bottleneck

The [saved readiness snapshot](../pipeline/readiness-snapshot.json) records missing personal inputs and pairing/runtime configuration. A signed iPhone build alone does not make the whole application process operational. Some surveyed products document integrated onboarding/profile UIs; those were not source/runtime-audited deeply enough to call them proven easier or more reliable.

We should add a single preflight showing the actual effective profile, missing facts/files, required executables, pairing/relay state and a harmless end-to-end fixture result. This is justified by our observed gaps even without a competitor proving a better implementation. Readiness has not been re-tested against live services in this comparison.

## What our existing system is worth keeping

- The original native iPhone review/edit/Send experience linked to Mac execution; most specialized comparators do not address that exact arrangement.
- Employer-first discovery, rich deterministic filters, dedup memory and nuanced liveness. JobSpy supplements coverage rather than replacing this work.
- Requirement-to-evidence evaluation and separate legitimacy analysis; keyword scores alone are narrower.
- Source-aware CV checks, explicit voice/story policy and a factual hook/anti-template letter workflow. Improve their enforcement and provenance.
- Durable action IDs, epoch handling, protected store writes, answer provenance and human asks. They still require targeted recovery/boundary validation.

These are existing capabilities, not a claim that our system is globally more reliable or secure. Only comparative fixtures/live trials could establish that.

## Recommended sequence

1. Configure personal inputs/runtime and establish a fake end-to-end baseline. Harden review/artifact/submission authorization before expanding live automation.
2. Implement verified document revisions and validation manifests; add final-PDF extraction checks.
3. Structure the approved story bank and implement a small advisory style lint pass.
4. Add a supplemental JobSpy adapter and measure incremental useful coverage.
5. Make stage/provenance/recovery records easier to inspect; add score diagnostics without confusing fit, parsing, style and truth.

No app behavior, frontend, dependency or service connection changed during this comparison. The evidence supports improving specific components, not rebuilding everything. Exact-component licensing still applies: JobOps has Commons Clause/AGPL text; several other references are AGPL or have no identified license.
