# Evaluation and tailored documents

> Current evaluation changes: [evidence and consistency audit](15-evaluation-readiness.md) supersedes the work-authorization and validator details below where noted.

## Evaluation is an agent technique, not a scoring service

The hunt hands a posting or found row to [evaluate-worker](../../jobs/modes/evaluate-worker.md), which follows [evaluate mode](../../jobs/modes/evaluate.md), [_shared](../../jobs/modes/_shared.md), [_writing](../../jobs/modes/_writing.md) and the local personal profile. There is no Node function that objectively computes fit from a CV. The evaluator reasons over evidence and emits structured output that deterministic code validates.

Hunt instructions describe batches of roughly 3–5 postings, optional researcher screening and independent workers. Store locking makes parallel adds safe; this is different from the companion's three browser slots. Application workers explicitly do not spawn subagents. No agents were launched for a real hunt during this review.

The evaluator first checks `job seen`, fetches the live posting, checks blacklist and age, then decides whether research is warranted. Closed/stale/below-bar postings are remembered with a reason through `job forget`. An undated posting ordinarily skips without memory so a later dated discovery can be reconsidered. A known job stops before duplicating work. Duplicates discovered only at `job add` exit 3 and are reported as known.

## Blocks and evidence

| Block | Work performed | What downstream uses |
|---|---|---|
| A | Role/archetype/seniority/location/culture summary, work authorization tier | Header metadata, role framing, geo warnings |
| B | Requirement-by-requirement mapping to approved CV evidence; hard vs adjacent gaps | Strengths, gaps, material truth constraints |
| C | Level and application strategy | Positioning, downlevel plan |
| D | Company type, compensation reliability, demand/competition | Comp display and risk assessment |
| E | Resume framing and edits to emphasize | Inputs for later tailoring |
| F | Interview narratives/preparation | Report, not permission to invent experience |
| G | Posting legitimacy/ghost-job evidence | Separate legitimacy/risk signal, never an arithmetic score modifier |

Five scoring dimensions guide the agent: CV match, target archetype/North Star, compensation, cultural signals and red flags. The global 1–5 score is explicitly **holistic**, not an average. Missing mandatory experience should materially lower match; preferred-only gaps are less costly. Personal adjustments must be explained. There is no calibrated probability model behind these scores or High/Medium/Low interview odds.

Default archetypes favor AI platform/LLMOps, automation, technical AI PM, solutions architecture, forward deployed and transformation work. Those defaults and shared role filters are inherited assumptions. Changing the target job family requires reviewing both agent policy and scanner filters, not just one label.

Research for D/G is bounded to five search queries under the mode. Compensation research is limited when salary is unstated; later market sanity-check is allowed under the described condition. These are prompt-level budgets. The tools do not count arbitrary external agent queries and enforce the budget centrally.

Work authorization has four machine values: `sponsors`, `not_needed`, `unstated`, `no_sponsorship`. It is agent classification from the posting and the person's local facts. This notebook does not validate anybody's legal eligibility.

## Machine Summary handoff

The report is Markdown with fixed header fields and a fenced YAML `## Machine Summary`. [machine-summary.mjs](../../jobs/lib/view/machine-summary.mjs) separates lenient reading from stricter addition checks. `checkMachineSummary` requires parseable company/role, a score within 0–5, an understood decision, and a valid work-auth value when present. `job add` refuses mismatching score/decision flags; it does not let flags silently override the summary.

Report metadata and Machine Summary are related but distinct. Display helpers still parse textual headers for compensation, location, legitimacy, strengths and other presentation fields. Avoid editing only one representation and assuming all readers use it.

The default thresholds are separate decisions:

| Threshold | Example/default | Meaning |
|---|---:|---|
| `tracker.min_score` | 3.0 in profile example | Keep a report/job instead of forgetting it |
| `tracker.deck_min_score` | 3.5 fallback in `buildJobs` | Initially surface accepted Apply/Consider jobs on the phone |
| `auto_pdf_score_threshold` | 3.0 per resume mode | Agent ordinarily builds tailored resume |
| Letter bar | 3.8 in resume mode | Build letter under that workflow |

A 3.2 job can therefore be stored and receive documents but not initially appear on the phone. Deck filtering also exempts already engaged application runs/dropped entries and applied history in specific paths. This is not one global minimum.

## Resume technique and artifacts

[resume mode](../../jobs/modes/resume.md) starts from that job's posting/report and approved CV/digest. It identifies the governing constraint and maps each qualification to real proof, selects relevant approved track-tagged bullets, chooses projects and puts posting keywords first only where true. `[ref]` material is reference for forms, not resume content. Limited synonym/opening-verb edits are allowed; new achievements, metrics, tools and dates are not.

The mode refuses Suspicious legitimacy and specified unmet hard citizenship/clearance gates before building. These checks are agent instructions; `build-cv-latex` does not independently research legitimacy or eligibility.

The per-job path is:

```text
approved sources + posting/report
    → agent writes data/work/N/resume.json
    → build-cv-latex: typed JSON → escaped template/sections → resume.tex
    → verify-cv-facts: sources/config → pass/warn/block
    → generate-latex: Tectonic preferred, pdflatex fallback → resume.pdf
    → verify-ats: structural advisory checks + keyword coverage
    → visual/read-through review
    → job file N resume <json|tex|pdf> into fixed job filenames
```

Relevant implementation pieces:

- `build-cv-latex`: renders role/project/education/skills/optional award sections; removes known track tags; escapes unsafe TeX text, handles bold spans and detects leftover placeholders/repeated openings. The mode controls content selection; the builder controls rendering.
- `cv-sections-core`: section-template support. Missing sections should disappear with their heading rather than leaving empty structure.
- `cv-templates`: standard/named flat templates and one-level packs; name collisions fail rather than silently choosing one. A listing and resolution use the same discovery path. Profile default, explicit name and optional fallback are distinct.
- `latex-escape`, `ascii-fold`, `track-tags`: text normalization and closed-vocabulary tag handling. An unknown tag can leak onto the page; it is not dynamically accepted just because an agent invented one.
- `generate-latex`: validates source, detects engines, compiles in the work folder, reports `compiled`, error and page count. pdflatex runs with `-no-shell-escape`. `pdfinfo` is preferred for page count with a fallback parser. Engine failure is not a successful PDF build.
- `verify-cv-facts`: normalizes markup/digits, extracts metric-shaped claims and certain nonnumeric fact classes, checks against sources/allowlists and forbidden phrases; coverage problems can return warn. This is useful lexical evidence checking, not full semantic entailment of every sentence.
- `verify-ats`: document structure and extraction heuristics, not a test against every employer's real ATS.

One page is the mode target; it says to cut material rather than shrink margins. Unsupported CJK on the LaTeX path and missing engines need honest failure reporting. An old compiler message suggesting an HTML CV fallback conflicts with the current resume mode, which permits LaTeX CVs only.

## Cover letters

The letter is separate from the resume renderer: agent-written HTML with the person's voice and truthful evidence, then [generate-pdf](../../jobs/scripts/cv/generate-pdf.mjs) via headless Chromium. It injects theme/page CSS, normalizes ATS-hostile punctuation in text, disables JavaScript and aborts network requests other than file/data. Output must be inside the intended root with symlinks resolved. It prints CSS-sized pages and counts the PDF page tree, then the CLI files HTML/PDF under fixed letter names.

Theme/render support does not establish that the content passed a fact gate. The workflow must run the checker and review; no central build transaction guarantees that every manually filed PDF passed all gates.

## Questions for later document work

- Which shared archetypes, content restrictions and one-page assumptions should remain for the actual target roles?
- Should document build/filing enforce fact-check provenance and reviewed artifact hashes rather than rely on agent sequencing?
- How should hard-stop review and low-score-but-user-requested jobs appear on the phone?
- How should unsupported languages, missing compiler dependencies and a failed letter render surface to the user?
