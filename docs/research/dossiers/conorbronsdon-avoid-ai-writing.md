# conorbronsdon/avoid-ai-writing

[Repository](https://github.com/conorbronsdon/avoid-ai-writing) · researched 2026-11-09 · selected implementation-path review

Role: Context-aware audit/rewrite with deterministic gate.

## Inputs, flow and technique

The editorial SKILL distinguishes writing contexts; its JS gate invokes pattern detection with context/source-mode options and a default finding-count threshold. It offers a reproducible pass/fail wrapper around selected findings.

## Limits and trust boundaries

The gate threshold counts findings; it is not a composite 0-100 quality score or authorship probability. Context-sensitive patterns can still yield false positives and cannot verify experience claims. Source paths were reviewed; the upstream test suite was not run.

## Fit and unresolved validation

Consider warning budgets and explainable findings, with approved exceptions and a separate truth gate. Evaluate rendered versus plain Markdown, technical/personal context, good human letters and phrase matches inside quotations.

No installation, account connection or live workflow was performed. Other than the separately documented four-case fact-token probe, upstream code/test suites were not executed.

## Pinned source evidence

- [SKILL.md](https://github.com/conorbronsdon/avoid-ai-writing/blob/30971f1c50c6412a0c414e8c7b15032a32b21939/SKILL.md) — blob `edd7dab00aad83333430741806a7862bdfe839a4`.
- [bin/avoid-ai-writing-gate.js](https://github.com/conorbronsdon/avoid-ai-writing/blob/30971f1c50c6412a0c414e8c7b15032a32b21939/bin/avoid-ai-writing-gate.js) — blob `2e87fdea9a7aa0d5dc83f3e9c17e2363ae7325dc`.

Function/symbol navigation is in [symbols.json](../symbols.json); lexical indexing is a navigation aid, not function-by-function verification.
