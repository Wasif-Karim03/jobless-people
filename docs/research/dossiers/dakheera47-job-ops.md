# DaKheera47/job-ops

[Repository](https://github.com/DaKheera47/job-ops) · researched 2026-11-09 · selected implementation-path review

Role: Discovery/scoring/drafting orchestration.

## Inputs, flow and technique

The orchestrator sequences discovery/import, scoring, selection and processing with progress/cancellation/challenge state. Scoring distinguishes job-fact review from candidate fit; ghostwriter builds per-job materials from selected context and manages generation settings/usage.

## Limits and trust boundaries

Useful separation of pipeline stages and generation artifacts. The actual inspected LICENSE contains Commons Clause as well as GNU AGPL text; GitHub NOASSERTION does not mean no conditions. Model prompts and stop-slop settings are guidance, not factual enforcement.

## Fit and unresolved validation

Architecture reference only until exact-component licensing and compatibility are reviewed. Evaluate cancel/resume, stale run state, score provenance, generation budget and failed render handling before copying a design.

No installation, account connection or live workflow was performed. Other than the separately documented four-case fact-token probe, upstream code/test suites were not executed.

## Pinned source evidence

- [LICENSE](https://github.com/DaKheera47/job-ops/blob/7fac74fc709aa64ba7b590042757101e39c5ec60/LICENSE) — blob `7894050b65e9906668d987c3eb77750a044d18f5`.
- [orchestrator/src/server/pipeline/orchestrator.ts](https://github.com/DaKheera47/job-ops/blob/7fac74fc709aa64ba7b590042757101e39c5ec60/orchestrator/src/server/pipeline/orchestrator.ts) — blob `b9ed508228f8978cc9d2a2bb8f0f24aee4affea7`.
- [orchestrator/src/server/pipeline/steps/score-jobs.ts](https://github.com/DaKheera47/job-ops/blob/7fac74fc709aa64ba7b590042757101e39c5ec60/orchestrator/src/server/pipeline/steps/score-jobs.ts) — blob `7a3b60c04ddd39c0bf876630950a5331b9c122e9`.
- [orchestrator/src/server/services/scorer.ts](https://github.com/DaKheera47/job-ops/blob/7fac74fc709aa64ba7b590042757101e39c5ec60/orchestrator/src/server/services/scorer.ts) — blob `895b0053826e519ab32e050fbc82fa04ebf14404`.
- [orchestrator/src/server/services/ghostwriter.ts](https://github.com/DaKheera47/job-ops/blob/7fac74fc709aa64ba7b590042757101e39c5ec60/orchestrator/src/server/services/ghostwriter.ts) — blob `fb0b277b9c7e7cca4d390cf39ef9cfbcbbc36cd2`.
- [docs-site/docs/features/ghostwriter.md](https://github.com/DaKheera47/job-ops/blob/7fac74fc709aa64ba7b590042757101e39c5ec60/docs-site/docs/features/ghostwriter.md) — blob `e31428ea840f694571d9f95593265b2ce4025f74`.

Function/symbol navigation is in [symbols.json](../symbols.json); lexical indexing is a navigation aid, not function-by-function verification.
