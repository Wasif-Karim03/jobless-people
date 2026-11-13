# xitanggg/open-resume

[Repository](https://github.com/xitanggg/open-resume) · researched 2026-11-09 · selected implementation-path review

Role: Browser-local PDF parsing and builder.

## Inputs, flow and technique

PDF parsing groups positioned text items into lines, derives sections and uses feature scoring to extract resume fields. The React PDF component renders structured resume data. This is layout-aware extraction rather than a universal semantic parser.

## Limits and trust boundaries

The inspected parser states a single-column English scope. Multi-column and multilingual resumes need separate evidence. Older push snapshot and AGPL label matter to maintenance/reuse decisions; an attractive browser builder does not warrant replacing the original iPhone UI.

## Fit and unresolved validation

Use extraction/round-trip ideas for validation. Compare known text/order, section boundaries, date ranges and links across single/multicolumn fixtures and language samples; distinguish unsupported layout from empty candidate data.

No installation, account connection or live workflow was performed. Other than the separately documented four-case fact-token probe, upstream code/test suites were not executed.

## Pinned source evidence

- [src/app/lib/parse-resume-from-pdf/index.ts](https://github.com/xitanggg/open-resume/blob/4f8255a2c763479837f69f1dccf2a3338730cd79/src/app/lib/parse-resume-from-pdf/index.ts) — blob `197c0940a53d0d6b33cc6c2299fb2ffa941c5bbc`.
- [src/app/lib/parse-resume-from-pdf/group-text-items-into-lines.ts](https://github.com/xitanggg/open-resume/blob/4f8255a2c763479837f69f1dccf2a3338730cd79/src/app/lib/parse-resume-from-pdf/group-text-items-into-lines.ts) — blob `36b76f3c24efdfde8fc6c8ce2d5b2b034be118af`.
- [src/app/lib/parse-resume-from-pdf/extract-resume-from-sections/lib/feature-scoring-system.ts](https://github.com/xitanggg/open-resume/blob/4f8255a2c763479837f69f1dccf2a3338730cd79/src/app/lib/parse-resume-from-pdf/extract-resume-from-sections/lib/feature-scoring-system.ts) — blob `ae28d21622e311ad382d8abd28d3ce37a9fa2787`.
- [src/app/components/Resume/ResumePDF/index.tsx](https://github.com/xitanggg/open-resume/blob/4f8255a2c763479837f69f1dccf2a3338730cd79/src/app/components/Resume/ResumePDF/index.tsx) — blob `b1ad01d757f942c6d019ef74226e3d66dea18787`.

Function/symbol navigation is in [symbols.json](../symbols.json); lexical indexing is a navigation aid, not function-by-function verification.
