# Contacts: discovery, enrichment and evidence

These are different operations. Discovery finds a possible person; enrichment adds attributes to a known identity; verification establishes identity, current employer and relevance; outreach sends a message. None implies the next. This research adds none of them to the current application-only UI.

## What the implementation reviews show

| Project | Starting input and technique | Useful pattern | Limitation / evidence needed |
|---|---|---|---|
| [fire-enrich](https://github.com/firecrawl/fire-enrich) | Rows with an email column, requested fields and model/crawl credentials; strategy dispatches agent research, validation and streaming progress | Per-field sources, progress events and concurrency control | Starts with a known email. Does not prove a discovered person is the hiring contact. External services receive inputs; inspected paths log email values |
| [linkedin-mcp-server](https://github.com/eliasbiondo/linkedin-mcp-server) | Authenticated browser session; keyword/location query becomes a LinkedIn people-search URL; HTML section parser returns profiles | Separate application use case, browser/auth adapter and tool interface; fail explicitly on unsupported layout | Account/browser dependency, layout drift and session handling. Search results are identity candidates, not proof of current role |
| [EmailFinder](https://github.com/Josue87/EmailFinder) | Domain search across search engines with parallel workers; union of extracted email strings | Simple source-adapter boundary | Archived, HTML-dependent; strings do not establish consent, deliverability, ownership or recruiter relevance |
| [con.cli](https://github.com/menicosia/con.cli) | Directory/contact identity plus company/location hints; optional People Data Labs lookup and enrichment | Candidate scoring, bounded results, caching and differentiated auth/credit/rate-limit errors | In inspected noninteractive selection, the best candidate can be selected despite ties or weak scores. Ambiguity needs an explicit unresolved state |
| [opportunity-hunter](https://github.com/yashvardhancs/opportunity-hunter) | Spreadsheet lead imports plus company hiring research | Preserve imported provenance and distinguish imported leads from research findings | Inspected importer processes XLSX, although docs advertise CSV too; company-key dedup can collapse different people. Small prototype with no identified license |

See [pinned source index](source-index.md) and each [dossier](dossiers/README.md) for exact files and commits. These paths were read, not run against accounts or real people.

## Import and matching details that matter

The opportunity-hunter importer searches an early window of worksheet rows for a company header, applies column aliases and merges normalized company/domain keys. Existing values take precedence. That is convenient for a company prospect list; it is unsafe to assume the same key identifies a person. A reliable people store would need separate company and person identities, source row IDs, import timestamps and conflict records. CSV support needs its own implementation check rather than inheriting a README claim.

con.cli combines identity hints and employment information when ranking candidates. Ranking is useful for review, but an automatic top-result choice hides uncertainty when two candidates tie or all evidence is weak. A future identity resolver should return candidates, supporting sources and an ambiguity flag. A paid provider response should retain the provider timestamp and matched fields; a successful HTTP response is not identity verification.

fire-enrich's orchestrator and API route illustrate queue/concurrency and streamed progress across research steps. Its email-first workflow is downstream of discovery. For a hiring-contact task, first establish the employer and likely team from the posting, then examine attributable public/company evidence, and only enrich a qualified candidate if needed. A confidence label without the underlying source and observation date is insufficient.

## Other surveyed options

[theHarvester](https://github.com/laramies/theHarvester) is a security/OSINT collection framework, not a recruiter-quality system. [Twenty](https://github.com/twentyhq/twenty) is primarily CRM infrastructure. Both were reviewed at documentation/metadata depth and would introduce broader product scope than requested. Neither is an immediate dependency recommendation.

## A future contact record, if separately scoped

Keep person ID, company ID, observed name/title, source URL, observed date, relationship to the job, identity-match evidence and verification state. Keep inferred email patterns separate from observed addresses. Model `unresolved`, `ambiguous` and `stale` explicitly. Preserve person-level duplicates until evidence supports a merge; never merge people merely because they share an employer.

An offline evaluation can use synthetic contacts with same-name employees, job changes, missing domains, contradictory titles and duplicate company rows. Measure whether the resolver abstains appropriately and preserves source records. No contact search, enrichment request, outreach action or account setup was performed during this research.
