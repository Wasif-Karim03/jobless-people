# reactive-resume/reactive-resume

[Repository](https://github.com/reactive-resume/reactive-resume) · researched 2026-11-09 · selected implementation-path review

Role: Schema-driven resume/application platform.

## Inputs, flow and technique

The selected paths cover typed resume data, an AI extraction template, cover-letter data and PDF diagnostics. PDF scoring combines weighted issue categories with blocker caps; tips do not count as penalties and repeated warning codes are not repeatedly charged.

## Limits and trust boundaries

The current repository is a broad monorepo, not just a resume component. PDF parseability score differs from job relevance or truth. Sampled issues mention localized dates and page-injected agent-directed text; these are unverified reports, not reproduced findings.

## Fit and unresolved validation

Study schema and diagnostic categories without importing a dashboard or altering the original UI. Evaluate extraction round-trip, hidden sections, date localization, user-origin text boundaries and artifact/version identity.

No installation, account connection or live workflow was performed. Other than the separately documented four-case fact-token probe, upstream code/test suites were not executed.

## Pinned source evidence

- [packages/schema/src/resume/data.ts](https://github.com/reactive-resume/reactive-resume/blob/fed8ab5aa02248b6d2198757d4608cf6a700aedf/packages/schema/src/resume/data.ts) — blob `97829d0a19ceda24725cc7bc49617f4dd86f181e`.
- [packages/resume/src/ats-pdf/score.ts](https://github.com/reactive-resume/reactive-resume/blob/fed8ab5aa02248b6d2198757d4608cf6a700aedf/packages/resume/src/ats-pdf/score.ts) — blob `fb31db8350d5a52d9ce5d5c4988a55b3cf98b011`.
- [packages/ai/src/resume/extraction-template.ts](https://github.com/reactive-resume/reactive-resume/blob/fed8ab5aa02248b6d2198757d4608cf6a700aedf/packages/ai/src/resume/extraction-template.ts) — blob `1a9caaaf837e898507b429530e45008b9f56b936`.
- [packages/resume/src/cover-letter.ts](https://github.com/reactive-resume/reactive-resume/blob/fed8ab5aa02248b6d2198757d4608cf6a700aedf/packages/resume/src/cover-letter.ts) — blob `195eb5fb4d687c2d3a69558504ddebb0124e819d`.

Function/symbol navigation is in [symbols.json](../symbols.json); lexical indexing is a navigation aid, not function-by-function verification.
