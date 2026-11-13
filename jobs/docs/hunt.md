# How a hunt runs

A hunt takes new postings from the boards to scored jobs with a resume, each in its own folder.
The main session runs it; agents do the work in parallel; every write goes through `bin/job.mjs`.

```
scan  →  data/scan/found.tsv  →  evaluate (fan-out)  →  data/jobs/<n>/ report + posting
                                                      →  resume (per job)  →  resume.* letter.*
                                                      →  people (per job)  →  people.tsv
```

## 1. Scan

`node scripts/scan/scan.mjs` reads `config/portals.yml`, asks configured supported sources, and merges into the persistent unresolved backlog
`data/scan/found.tsv`: one row per new posting (`url found company title location posted
source note`, followed by `last_seen liveness checked_at liveness_reason`). A posting the store knows (a job, the archive or the memory, by URL, apply link
or company and role) is never in it. `scripts/scan/scan-ats-full.mjs` and
`scripts/scan/linkedin-guest-scan.mjs` add to the same file. `modes/scan.md` has the flags.

`data/scan/history.tsv` is the scanner's own log (it catches the same posting cross-listed on
two boards); it dedupes nothing.

## 2. Screen (optional)

For a long `found.tsv`, the researcher agent (`.claude/agents/researcher.md`, Sonnet) screens
batches in parallel: liveness, title fit, the blacklist. It reads, writes only the file its
prompt names (outside `data/`), and returns the rows worth evaluating.

## 3. Evaluate: the fan-out

Split the rows into batches of three to five and start one agent per batch, all in one message
(or a Workflow when you ask for one). Each agent's prompt is `modes/evaluate-worker.md` plus its
rows, nothing else: the evaluate prompt is the mode, never a brief written into a scratchpad,
so every worker scores the same way and a fix to the mode reaches the next hunt.

Each worker follows `modes/evaluate.md`: `job seen` first, then the evaluation, then either
`job forget --why scored-low --report <decision.md>` (established low fit with an explicit empty unresolved_requirements list; unresolved evidence stays for review) or `job add` and `job file <n> posting`. It
answers one line per posting: `#<n> Company: Role score decision` or `skipped: Company: Role <why>`.

Parallel workers are safe without a claims file:

- `job add` takes the store lock, so numbers stay plain and contiguous however many add at once.
- `job add` refuses a URL, apply link or company and role already known (exit 3), so two workers
  holding the same posting add it once; the second gets "already known" and says skipped.
- Each job is its own folder, so two jobs at the same company never share files.

## 4. Resume

For each added job at or above the resume bar (`config/profile.yml`), one agent runs
`modes/resume.md`: it builds in `data/work/<n>/` and `job file <n> resume|letter` takes the
files in under their fixed names. Agents for different jobs run in parallel; the same company
is no longer a race.

## 5. People

People search and outreach are outside this version.

## 6. Close

`node bin/job.mjs view` regenerates `data/applications.md`; `node bin/job.mjs check` says the
store is sound. Report to you: added (with numbers and scores), skipped and why, resumes built.

## Who does what

| Step | Agent | Model |
|---|---|---|
| Scan, close | the main session | — |
| Screen | researcher | Sonnet |
| Evaluate | general-purpose, prompt `modes/evaluate-worker.md` | Sonnet |
| Resume, letter | general-purpose, prompt `modes/resume.md` | Sonnet; the main session reviews |

The fan-out is for hunts. Tidy-ups, audits and code fixes run in the main session.

## Supplemental offline discovery and evidence diagnostics

[JobSpy import and fit diagnostics](import-jobspy.md) describes the new source adapter and reproducible evidence-coverage stage. Import previews do not scrape or add evaluated jobs; `--enqueue` enters the existing unresolved backlog with raw provenance saved separately. Eligibility/liveness and contextual evaluation remain required. Fit diagnostics expose literal matches to approved evidence IDs and do not replace the holistic evaluation.

Discovery policy: `config/portals.local.yml` overrides shared filters and source lists. Profile queries alone do not set ATS title filters. LinkedIn rechecks returned age and configured description rules, and reports partial coverage on caps/errors. A search result is a candidate for evaluation, not verified eligibility or fit. `found.tsv` preserves unresolved prior rows; repeat URL observations refresh metadata and preserve first-found dates. Actual checks persist liveness state/timestamp/reason. Curated scans write `data/scan/sources.latest.json` with failed, partial and handoff counts; an empty partial response does not establish zero vacancies.
