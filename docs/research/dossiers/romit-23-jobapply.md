# romit-23/jobapply

[Repository](https://github.com/romit-23/jobapply) · researched 2026-11-09 · selected implementation-path review

Role: JobSpy-to-fit-to-tailored-documents workflow.

## Inputs, flow and technique

A graph models discovery, job-description parsing, scoring, tailoring, rendering and persistence. Agents use structured resume/letter outputs, profile validation and a ledger. The letter agent produces four plain-text parts with bounded context slices.

## Limits and trust boundaries

Explicit stages and durable artifacts are useful debugging boundaries. Context truncation can omit qualifications; schema-valid output can still invent facts. This is not evidence of universal form filling or submission guarantees.

## Fit and unresolved validation

Compare stage contracts with our current worker/store protocol. Evaluate context limits, missing profile inputs, restart/replay behavior, generation failure and correspondence between ledger entries and actual artifacts.

No installation, account connection or live workflow was performed. Other than the separately documented four-case fact-token probe, upstream code/test suites were not executed.

## Pinned source evidence

- [jobapply/graph.py](https://github.com/romit-23/jobapply/blob/de37ea55b566d076433d41d84f4f1f186b8c724c/jobapply/graph.py) — blob `07837a8219fe44bdd92577ddc021ecc97261a745`.
- [jobapply/agents/resume_tailor.py](https://github.com/romit-23/jobapply/blob/de37ea55b566d076433d41d84f4f1f186b8c724c/jobapply/agents/resume_tailor.py) — blob `bcd1379feb54196930438e91e9637c0a9b20e19a`.
- [jobapply/agents/cover_letter.py](https://github.com/romit-23/jobapply/blob/de37ea55b566d076433d41d84f4f1f186b8c724c/jobapply/agents/cover_letter.py) — blob `4382d2b126c2a30a18cdca86e97121910bfd03f3`.
- [jobapply/profile_validation.py](https://github.com/romit-23/jobapply/blob/de37ea55b566d076433d41d84f4f1f186b8c724c/jobapply/profile_validation.py) — blob `af32e1325f7a1117e983996ba3fab9b3a111724e`.
- [jobapply/ledger.py](https://github.com/romit-23/jobapply/blob/de37ea55b566d076433d41d84f4f1f186b8c724c/jobapply/ledger.py) — blob `4e09b182e807f23eebba20a345eb4e7e6eedd2ae`.

Function/symbol navigation is in [symbols.json](../symbols.json); lexical indexing is a navigation aid, not function-by-function verification.
