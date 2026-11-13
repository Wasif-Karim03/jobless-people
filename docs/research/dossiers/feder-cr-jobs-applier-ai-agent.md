# feder-cr/Jobs_Applier_AI_Agent

[Repository](https://github.com/feder-cr/Jobs_Applier_AI_Agent) · researched 2026-11-09 · selected implementation-path review

Role: Current AIHawk browser application agent.

## Inputs, flow and technique

The reviewed current AIHawk uses browser tools and structured model outputs to prepare a form, returning ready/blocked and a submit selector. The dry-run branch exits before its explicit submission path. submit_and_verify clicks and reads the page to classify submitted, rejected or unknown outcomes; a clicked-but-unconfirmed result differs from never submitted.

## Limits and trust boundaries

SQLite state, secret storage and plugin discovery are separate modules. This revision differs materially from older tutorials. Preparation prompts permit some fallback answers; structured outputs do not prove truth. Reviewing the explicit submit function is not a comprehensive audit of every tool click during preparation.

## Fit and unresolved validation

Use outcome-state/evidence ideas with our reviewed-artifact and action-identity protocol. Test blocked forms, unknown answers, changed artifacts, post-click timeouts and reconciliation before retrying. No browser session or application was executed.

No installation, account connection or live workflow was performed. Other than the separately documented four-case fact-token probe, upstream code/test suites were not executed.

## Pinned source evidence

- [src/aihawk/apply.py](https://github.com/feder-cr/Jobs_Applier_AI_Agent/blob/1488dcd824694123a194aa18d6b81a6c556d66c4/src/aihawk/apply.py) — blob `8b04e58316fb131ac740f7ef51c0e9c7cac8382a`.
- [src/aihawk/shortlist.py](https://github.com/feder-cr/Jobs_Applier_AI_Agent/blob/1488dcd824694123a194aa18d6b81a6c556d66c4/src/aihawk/shortlist.py) — blob `3143fd27aed319f124fabd17fd1ee77254b56200`.
- [src/aihawk/store.py](https://github.com/feder-cr/Jobs_Applier_AI_Agent/blob/1488dcd824694123a194aa18d6b81a6c556d66c4/src/aihawk/store.py) — blob `839b6f99a1c9e94fae295fd91b8ff2d93dc98999`.
- [src/aihawk/secret.py](https://github.com/feder-cr/Jobs_Applier_AI_Agent/blob/1488dcd824694123a194aa18d6b81a6c556d66c4/src/aihawk/secret.py) — blob `b56baffc82353474d13680627ee12bbc8bf268ab`.
- [src/aihawk/plugins.py](https://github.com/feder-cr/Jobs_Applier_AI_Agent/blob/1488dcd824694123a194aa18d6b81a6c556d66c4/src/aihawk/plugins.py) — blob `0c80a05ee4e75c8f72e4c4a13e9ad4151854d254`.

Function/symbol navigation is in [symbols.json](../symbols.json); lexical indexing is a navigation aid, not function-by-function verification.
