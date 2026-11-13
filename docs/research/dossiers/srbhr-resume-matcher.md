# srbhr/Resume-Matcher

[Repository](https://github.com/srbhr/Resume-Matcher) · researched 2026-11-09 · selected implementation-path review

Role: ATS breakdown, tailoring and writing review.

## Inputs, flow and technique

ATS service computes an explainable weighted heuristic: keyword 40, skills 20, title 15, sections 15 and dates 10, redistributing unavailable components. Hidden/nonrendered content is excluded. Preservation/quality helpers and keyword forcing feed a bounded writing review/revision loop with structured diffs and checks.

## Limits and trust boundaries

This separates useful component signals, but the total is not an independently measured employer ATS acceptance rate. Added/dropped fact checks improve on one-way preservation yet still need ownership and meaning review. A sampled issue reports a PDF fallback worker hang; that report was not reproduced.

## Fit and unresolved validation

Highest-priority reference for fact checks and controlled editing. Evaluate title truthfulness, missing inputs, contradictory facts, negation, numerical additions and revision termination; run the upstream tests only in a separately scoped integration experiment.

No installation, account connection or live workflow was performed. Other than the separately documented four-case fact-token probe, upstream code/test suites were not executed.

## Pinned source evidence

- [apps/backend/app/services/ats.py](https://github.com/srbhr/Resume-Matcher/blob/950b700b3cc84ba8543e954d4212d7c375b09a27/apps/backend/app/services/ats.py) — blob `340ed5fca2de4a258bb71ae2e1f946d1f56da693`.
- [apps/backend/app/services/resume_preservation.py](https://github.com/srbhr/Resume-Matcher/blob/950b700b3cc84ba8543e954d4212d7c375b09a27/apps/backend/app/services/resume_preservation.py) — blob `3b90979932291e227671454aec67eb47f5bddc5e`.
- [apps/backend/app/services/writing_loop.py](https://github.com/srbhr/Resume-Matcher/blob/950b700b3cc84ba8543e954d4212d7c375b09a27/apps/backend/app/services/writing_loop.py) — blob `2f1ef4b735e8bc187089392967fb27dde6a2dcf4`.
- [apps/backend/app/services/writing_quality.py](https://github.com/srbhr/Resume-Matcher/blob/950b700b3cc84ba8543e954d4212d7c375b09a27/apps/backend/app/services/writing_quality.py) — blob `7dd01d4d51b4dde51a8f9063600d54901ef493cb`.
- [apps/backend/app/services/keyword_forcing.py](https://github.com/srbhr/Resume-Matcher/blob/950b700b3cc84ba8543e954d4212d7c375b09a27/apps/backend/app/services/keyword_forcing.py) — blob `76c1b256e5f3fb193b081917b295bb32cd0fd6e7`.

Function/symbol navigation is in [symbols.json](../symbols.json); lexical indexing is a navigation aid, not function-by-function verification.
