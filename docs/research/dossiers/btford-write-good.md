# btford/write-good

[Repository](https://github.com/btford/write-good) · researched 2026-11-09 · selected implementation-path review

Role: Local phrase/passive/wordiness diagnostics.

## Inputs, flow and technique

The JS entry point combines independent lexical/style checkers and returns suggestions located in text. Options select individual checkers, including optional e-prime. The package manifest records its dependency boundary.

## Limits and trust boundaries

Explainable local suggestions can help wordiness review without a model call. Passive voice, adverbs and hedges sometimes preserve accurate scope; deleting them mechanically can overstate responsibility. No authorship or fact guarantee is implied.

## Fit and unresolved validation

Consider an advisory editor adapter only. Test offsets on Unicode/multiline text, factual qualifiers and accepted technical terminology; retain rationale and allow dismissal rather than automatic rewriting.

No installation, account connection or live workflow was performed. Other than the separately documented four-case fact-token probe, upstream code/test suites were not executed.

## Pinned source evidence

- [write-good.js](https://github.com/btford/write-good/blob/6940b034c6f5a7e101c01a24d651a778fc3fe435/write-good.js) — blob `911e796a6a3de1690769560c719afde121cd0626`.
- [package.json](https://github.com/btford/write-good/blob/6940b034c6f5a7e101c01a24d651a778fc3fe435/package.json) — blob `33237dc07f25787195c54b406a06a7719d9e42bb`.

Function/symbol navigation is in [symbols.json](../symbols.json); lexical indexing is a navigation aid, not function-by-function verification.
