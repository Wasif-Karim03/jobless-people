# Josue87/EmailFinder

[Repository](https://github.com/Josue87/EmailFinder) · researched 2026-11-09 · selected implementation-path review

Role: Search-engine domain email extraction.

## Inputs, flow and technique

The core dispatches domain searches across four search engines with a thread pool; extractor code gathers email-shaped strings from results and unions them. This is lightweight public-web collection.

## Limits and trust boundaries

The repository is archived and extraction depends on changing search HTML. A matching domain/string proves neither person identity nor current ownership, deliverability or recruiter relevance.

## Fit and unresolved validation

Historical adapter reference, not an immediate dependency. Offline fixtures should test obfuscated addresses, malformed strings, stale pages, source attribution and one-engine failure before any live use.

No installation, account connection or live workflow was performed. Other than the separately documented four-case fact-token probe, upstream code/test suites were not executed.

## Pinned source evidence

- [emailfinder/core.py](https://github.com/Josue87/EmailFinder/blob/0676bc0343f7b66b59e051138499be9fd21d89e0/emailfinder/core.py) — blob `6d29beb9fccc7179f0b045315acd91c664e665f1`.
- [emailfinder/extractor.py](https://github.com/Josue87/EmailFinder/blob/0676bc0343f7b66b59e051138499be9fd21d89e0/emailfinder/extractor.py) — blob `6ddeaea177609e8dd1bf1aad60728a87559e0917`.

Function/symbol navigation is in [symbols.json](../symbols.json); lexical indexing is a navigation aid, not function-by-function verification.
