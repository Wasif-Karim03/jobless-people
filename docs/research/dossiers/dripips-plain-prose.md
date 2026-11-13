# dripips/plain-prose

[Repository](https://github.com/dripips/plain-prose) · researched 2026-11-09 · selected implementation-path review

Role: Context-aware multilingual rules and checker.

## Inputs, flow and technique

The reviewed local JS checker and SKILL use contextual exceptions and multilingual English/Russian/German material. This illustrates making phrase rules aware of surrounding usage instead of globally banning words.

## Limits and trust boundaries

Rule breadth and phrase counts do not establish detection accuracy or factual fidelity. The checker was read but not executed; no comparative benchmark was performed.

## Fit and unresolved validation

Investigate exception/context design for a selected local lint layer. Include correct technical terms, quotations, dates, mixed-language documents and human prose that should remain unchanged.

No installation, account connection or live workflow was performed. Other than the separately documented four-case fact-token probe, upstream code/test suites were not executed.

## Pinned source evidence

- [check.js](https://github.com/dripips/plain-prose/blob/046e2bf65a5da3b299fe3cd51f306276af30e66d/check.js) — blob `8b0d24cc5a8c65e4c2ff34c4cc0e9aeb2c0d5e8e`.
- [SKILL.md](https://github.com/dripips/plain-prose/blob/046e2bf65a5da3b299fe3cd51f306276af30e66d/SKILL.md) — blob `2e32b309db3d4d6fe98af44cc96344fa147a4ae4`.

Function/symbol navigation is in [symbols.json](../symbols.json); lexical indexing is a navigation aid, not function-by-function verification.
