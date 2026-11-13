# eliasbiondo/linkedin-mcp-server

[Repository](https://github.com/eliasbiondo/linkedin-mcp-server) · researched 2026-11-09 · selected implementation-path review

Role: Authenticated LinkedIn people/job browser adapter.

## Inputs, flow and technique

SearchPeopleUseCase uses an authenticated browser port, builds a keyword/location LinkedIn URL and parses search sections. Profile authentication lives in a separate adapter; a tool wrapper exposes the use case. Unsupported layout is reported explicitly.

## Limits and trust boundaries

Browser session credentials and page-layout drift remain real dependencies. Search candidates do not establish current employer or hiring authority. No account was connected and no people search was run.

## Fit and unresolved validation

For separately scoped contact research, preserve identity candidates and source dates, and abstain on ambiguity. Evaluate unsupported SDUI layouts, login expiry, same-name profiles and stale employment evidence.

No installation, account connection or live workflow was performed. Other than the separately documented four-case fact-token probe, upstream code/test suites were not executed.

## Pinned source evidence

- [src/linkedin_mcp_server/application/search_people.py](https://github.com/eliasbiondo/linkedin-mcp-server/blob/042fd22c20c447b7da9c7a31eef77a50c8bd24bb/src/linkedin_mcp_server/application/search_people.py) — blob `96ebc20e5a7711845c7e773ad89f351e95acb4d7`.
- [src/linkedin_mcp_server/adapters/driven/profile_auth.py](https://github.com/eliasbiondo/linkedin-mcp-server/blob/042fd22c20c447b7da9c7a31eef77a50c8bd24bb/src/linkedin_mcp_server/adapters/driven/profile_auth.py) — blob `2976433297f79bc885cbe5e26388e321a1c758e4`.
- [src/linkedin_mcp_server/adapters/driving/mcp_tools/person.py](https://github.com/eliasbiondo/linkedin-mcp-server/blob/042fd22c20c447b7da9c7a31eef77a50c8bd24bb/src/linkedin_mcp_server/adapters/driving/mcp_tools/person.py) — blob `8b230a1fdf4fc79632b3d0ffe5205d186e9a6fad`.

Function/symbol navigation is in [symbols.json](../symbols.json); lexical indexing is a navigation aid, not function-by-function verification.
