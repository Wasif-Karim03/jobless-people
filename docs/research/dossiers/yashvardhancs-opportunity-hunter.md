# yashvardhancs/opportunity-hunter

[Repository](https://github.com/yashvardhancs/opportunity-hunter) · researched 2026-11-09 · selected implementation-path review

Role: Company leads and contact-export importer.

## Inputs, flow and technique

The inspected importer loops XLSX files, finds company headers within early rows, normalizes aliases and merges company/domain records with existing values preferred. An agent module researches company hiring context using profile/public-source input.

## Limits and trust boundaries

Documentation advertises CSV too, but that support is not established by this importer. Company-based dedup can collapse people. Small prototype, no identified license and no live behavior verified.

## Fit and unresolved validation

Concept reference for import provenance only. Test CSV separately, same-company people, conflicting fields, Unicode company names and retained original rows; do not treat generated research as verified contact evidence.

No installation, account connection or live workflow was performed. Other than the separately documented four-case fact-token probe, upstream code/test suites were not executed.

## Pinned source evidence

- [scripts/import_leads.py](https://github.com/yashvardhancs/opportunity-hunter/blob/ea70faa8963b6bf6e35aa9f6b4bca103bb4b434e/scripts/import_leads.py) — blob `2c726e22e9019b14f29e6a4f6a19fb827e709bcb`.
- [server/agent.mjs](https://github.com/yashvardhancs/opportunity-hunter/blob/ea70faa8963b6bf6e35aa9f6b4bca103bb4b434e/server/agent.mjs) — blob `82c9db53c985b17e04c1d9ab658fa6a4e2273ab3`.

Function/symbol navigation is in [symbols.json](../symbols.json); lexical indexing is a navigation aid, not function-by-function verification.
