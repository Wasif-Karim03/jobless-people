# GodsScion/Auto_job_applier_linkedIn

[Repository](https://github.com/GodsScion/Auto_job_applier_linkedIn) · researched 2026-11-09 · selected implementation-path review

Role: LinkedIn Easy Apply automation.

## Inputs, flow and technique

A large Selenium runner drives LinkedIn login/search/filter and Easy Apply dialogs, using configuration and AI prompt helpers for answers. The reviewed dry-run configuration reaches the review flow and discards rather than taking its ordinary final submission path.

## Limits and trust boundaries

Useful reference for platform-specific modal/field handling, but broad script state and UI selectors couple behavior to a changing site. AI answers and user-configured defaults require evidence checks; a dry-run option is not a universal action interceptor.

## Fit and unresolved validation

Keep as a targeted comparison rather than replace our employer-form pipeline. Validate unknown fields, conditional questions, account/session errors, changed modal layouts and the exact last-click boundary using fixtures first.

No installation, account connection or live workflow was performed. Other than the separately documented four-case fact-token probe, upstream code/test suites were not executed.

## Pinned source evidence

- [runAiBot.py](https://github.com/GodsScion/Auto_job_applier_linkedIn/blob/e0b2401a7a7b333eab0b518e80be5285c3ee85c5/runAiBot.py) — blob `148e295eb72f59e615bc534ac824604db8960d5f`.
- [modules/ai/prompts.py](https://github.com/GodsScion/Auto_job_applier_linkedIn/blob/e0b2401a7a7b333eab0b518e80be5285c3ee85c5/modules/ai/prompts.py) — blob `fe80f47464970740288b5eb774d28dd0a12b6127`.
- [config/settings.py](https://github.com/GodsScion/Auto_job_applier_linkedIn/blob/e0b2401a7a7b333eab0b518e80be5285c3ee85c5/config/settings.py) — blob `85ff4b3622cca84f57bcef84c6668ce5b6b6f851`.

Function/symbol navigation is in [symbols.json](../symbols.json); lexical indexing is a navigation aid, not function-by-function verification.
