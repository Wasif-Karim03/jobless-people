# textlint-ja/textlint-rule-preset-ai-writing

[Repository](https://github.com/textlint-ja/textlint-rule-preset-ai-writing) · researched 2026-11-09 · selected implementation-path review

Role: AI-style rules for Japanese technical writing.

## Inputs, flow and technique

The entry point composes five writing rules. Selected hype-expression and colon-continuation rules show pattern-based textlint reporting oriented to Japanese expressions and formatting conventions.

## Limits and trust boundaries

Composable rules and localized findings are useful design patterns. An English cover letter needs different fixtures and exceptions; literal reuse can miss its real problems while flagging harmless text. Rules do not verify candidate facts.

## Fit and unresolved validation

Study rule structure rather than enable a language-mismatched preset. Evaluate language/genre dispatch and location fidelity with Japanese/English samples before any integration.

No installation, account connection or live workflow was performed. Other than the separately documented four-case fact-token probe, upstream code/test suites were not executed.

## Pinned source evidence

- [src/index.ts](https://github.com/textlint-ja/textlint-rule-preset-ai-writing/blob/45bb6485062b96a8578c5fa6ae37a41de01d9b80/src/index.ts) — blob `9fb85ed7bd4a5f6f6b7eddfc92528923ec6a4105`.
- [src/rules/no-ai-hype-expressions.ts](https://github.com/textlint-ja/textlint-rule-preset-ai-writing/blob/45bb6485062b96a8578c5fa6ae37a41de01d9b80/src/rules/no-ai-hype-expressions.ts) — blob `d709b0242ae43e0d18c4cca77e52a4e841f7c076`.
- [src/rules/no-ai-colon-continuation.ts](https://github.com/textlint-ja/textlint-rule-preset-ai-writing/blob/45bb6485062b96a8578c5fa6ae37a41de01d9b80/src/rules/no-ai-colon-continuation.ts) — blob `bec91964774c479441e7f59eed2db4abfe656f52`.

Function/symbol navigation is in [symbols.json](../symbols.json); lexical indexing is a navigation aid, not function-by-function verification.
