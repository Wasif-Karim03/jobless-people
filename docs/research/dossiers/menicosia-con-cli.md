# menicosia/con.cli

[Repository](https://github.com/menicosia/con.cli) · researched 2026-11-09 · selected implementation-path review

Role: Directory/GitHub identity plus PDL enrichment.

## Inputs, flow and technique

Enrichment combines directory/GitHub identity hints with optional People Data Labs candidates. Name/company/location and employment evidence contribute to ranking; the client bounds candidates and separates provider auth, credit and rate-limit failures with caching paths.

## Limits and trust boundaries

The inspected noninteractive path can choose a best match with weak/tied evidence. Provider success is not identity proof. Extra accounts/credits and private directory context make this different from a global public recruiter finder.

## Fit and unresolved validation

Useful error and provenance patterns for a separately scoped resolver. Require explicit ambiguity, preserve alternatives and test zero-score ties, employer changes and provider outages; no paid calls were made.

No installation, account connection or live workflow was performed. Other than the separately documented four-case fact-token probe, upstream code/test suites were not executed.

## Pinned source evidence

- [src/con/enrich.py](https://github.com/menicosia/con.cli/blob/1e91d1b02092bad4efa75b3a62766fc334e8e84b/src/con/enrich.py) — blob `df7eeaaf0f0854399fc0d937e42f4bb6be35b6c2`.
- [src/con/pdl/client.py](https://github.com/menicosia/con.cli/blob/1e91d1b02092bad4efa75b3a62766fc334e8e84b/src/con/pdl/client.py) — blob `3b9d9e60cb8a2657be2c84f26a6f2dc9317b0139`.

Function/symbol navigation is in [symbols.json](../symbols.json); lexical indexing is a navigation aid, not function-by-function verification.
