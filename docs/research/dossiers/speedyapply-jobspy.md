# speedyapply/JobSpy

[Repository](https://github.com/speedyapply/JobSpy) · researched 2026-11-09 · selected implementation-path review

Role: Multiboard scraper adapter.

## Inputs, flow and technique

Search terms, geography, site selection and scraper options enter scrape_jobs. Pydantic models normalize inputs; a thread pool dispatches site adapters. Results become typed job rows and a DataFrame, with optional compensation annualization and source-specific warnings/errors. Records helpers serialize rows for output.

## Limits and trust boundaries

The inspected Indeed and LinkedIn adapters show why a common schema does not eliminate site-specific request/detail parsing. Preserve raw values, source URL and scrape time alongside normalized fields. A result list is discovery evidence, not a live vacancy or application confirmation.

## Fit and unresolved validation

Prototype an isolated discovery adapter that hands candidates to our existing normalizer/store writer. Exercise partial adapter failure, duplicates, stale URLs and hourly versus annual currency; no scraping was run.

No installation, account connection or live workflow was performed. Other than the separately documented four-case fact-token probe, upstream code/test suites were not executed.

## Pinned source evidence

- [jobspy/__init__.py](https://github.com/speedyapply/JobSpy/blob/68b88d6909a2342ad75fbb945c4204a3a7ed6665/jobspy/__init__.py) — blob `58703375151ae31190d8161b9543f122e39addb5`.
- [jobspy/model.py](https://github.com/speedyapply/JobSpy/blob/68b88d6909a2342ad75fbb945c4204a3a7ed6665/jobspy/model.py) — blob `38b3d032f2be8904cdfdf2d4f2b313809c8fe801`.
- [jobspy/indeed/__init__.py](https://github.com/speedyapply/JobSpy/blob/68b88d6909a2342ad75fbb945c4204a3a7ed6665/jobspy/indeed/__init__.py) — blob `c1783d399e156e239b0b7f3e7f3f82de3deefd04`.
- [jobspy/linkedin/__init__.py](https://github.com/speedyapply/JobSpy/blob/68b88d6909a2342ad75fbb945c4204a3a7ed6665/jobspy/linkedin/__init__.py) — blob `cfc5b599963329479fb53b25acfa72473d9b1fe1`.
- [jobspy/records.py](https://github.com/speedyapply/JobSpy/blob/68b88d6909a2342ad75fbb945c4204a3a7ed6665/jobspy/records.py) — blob `433dd7a173103311aecb705287fcbfc3a8dc6d2b`.

Function/symbol navigation is in [symbols.json](../symbols.json); lexical indexing is a navigation aid, not function-by-function verification.
