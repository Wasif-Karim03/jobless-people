# tbhb/vale-ai-tells

[Repository](https://github.com/tbhb/vale-ai-tells) · researched 2026-11-09 · selected implementation-path review

Role: Vale AI-tell rule collection.

## Inputs, flow and technique

YAML rules identify contrastive formulas, empty padding and dash usage; experimental documentation separates broader statistical indicators. The rules emit localized style findings through Vale rather than editing candidate facts themselves.

## Limits and trust boundaries

The inspected dash rule assigns error severity to both em and en dashes, causing legitimate resume date ranges to trigger. Formula matches depend on context. Experimental metrics and phrase matches are not calibrated authorship estimates.

## Fit and unresolved validation

Use a small advisory subset with genre exclusions, allowlists and examples. Measure false positives on strong human letters, technical language, dates and quoted job descriptions before making any finding blocking.

No installation, account connection or live workflow was performed. Other than the separately documented four-case fact-token probe, upstream code/test suites were not executed.

## Pinned source evidence

- [styles/ai-tells/ContrastiveFormulas.yml](https://github.com/tbhb/vale-ai-tells/blob/51f646e366ba7c9dcb078ebeae345b7ff353eb3b/styles/ai-tells/ContrastiveFormulas.yml) — blob `5b7131ac6b3069ca86744e11d0996be204d61930`.
- [styles/ai-tells/EmptyPadding.yml](https://github.com/tbhb/vale-ai-tells/blob/51f646e366ba7c9dcb078ebeae345b7ff353eb3b/styles/ai-tells/EmptyPadding.yml) — blob `d825b4573e21fe6a9b68ced35e6750b53c4d47f9`.
- [styles/ai-tells/EmDashUsage.yml](https://github.com/tbhb/vale-ai-tells/blob/51f646e366ba7c9dcb078ebeae345b7ff353eb3b/styles/ai-tells/EmDashUsage.yml) — blob `cbe9bac459c4aa220e6966ed2867e34ce2f46f17`.
- [EXPERIMENTAL.md](https://github.com/tbhb/vale-ai-tells/blob/51f646e366ba7c9dcb078ebeae345b7ff353eb3b/EXPERIMENTAL.md) — blob `ce0212c07e97e06472be68261ab110f31b1cf7ef`.

Function/symbol navigation is in [symbols.json](../symbols.json); lexical indexing is a navigation aid, not function-by-function verification.
