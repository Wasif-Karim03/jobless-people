# firecrawl/fire-enrich

[Repository](https://github.com/firecrawl/fire-enrich) · researched 2026-11-09 · selected implementation-path review

Role: Email-seeded research/enrichment.

## Inputs, flow and technique

An API route accepts rows, email-column selection and requested enrichment fields. Agent strategy/orchestrator stages email/person/company research and validation, bounds concurrent work and streams progress. Model and crawling credentials come from configured inputs/environment.

## Limits and trust boundaries

This starts with an email seed. Source URLs and confidence labels are evidence to inspect, not verified identity/current employment. Inspected paths log emails and send inputs to external APIs; no real enrichment was performed.

## Fit and unresolved validation

Useful queue/progress/provenance patterns for a separately scoped contact research tool. Test wrong-person sources, stale employment, unsupported fields, provider timeouts and partial results before considering adoption.

No installation, account connection or live workflow was performed. Other than the separately documented four-case fact-token probe, upstream code/test suites were not executed.

## Pinned source evidence

- [app/api/enrich/route.ts](https://github.com/firecrawl/fire-enrich/blob/4ce8ba2fcf8a65578208e2caa729b47bca0ab5ac/app/api/enrich/route.ts) — blob `8dab28643cb343c14afe7916b29530f658bd803c`.
- [lib/agent-architecture/orchestrator.ts](https://github.com/firecrawl/fire-enrich/blob/4ce8ba2fcf8a65578208e2caa729b47bca0ab5ac/lib/agent-architecture/orchestrator.ts) — blob `90f908ce9d1cf08e9d9f763427b37c398cd3117d`.
- [lib/strategies/agent-enrichment-strategy.ts](https://github.com/firecrawl/fire-enrich/blob/4ce8ba2fcf8a65578208e2caa729b47bca0ab5ac/lib/strategies/agent-enrichment-strategy.ts) — blob `3b95894e1d521645f9b7532eacb636313d296dd9`.
- [lib/config/enrichment.ts](https://github.com/firecrawl/fire-enrich/blob/4ce8ba2fcf8a65578208e2caa729b47bca0ab5ac/lib/config/enrichment.ts) — blob `da79711f29e8e25ebf7a128e30c0243d69315e73`.

Function/symbol navigation is in [symbols.json](../symbols.json); lexical indexing is a navigation aid, not function-by-function verification.
