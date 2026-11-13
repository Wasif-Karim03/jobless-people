# PDF validation hardening — 2026-11-11

Follow-up to [compiled tailoring tests](18-tailoring-pdf-validation.md). The three résumé texts, LaTeX files and PDFs remain byte-for-byte unchanged. This pass strengthens validation records and filing policy, not applicant facts, layout or job eligibility.

## Reproduced gaps

- The former distinct-word comparison accepted a PDF that swapped 500-example and 50-example accomplishments while retaining all original tokens. It also accepted loss of “not” in a sufficiently long sentence with over 95% word coverage.
- Appended text and omitted repetitions could remain invisible to a one-way set comparison. This did not establish that a PDF matched the intended source.
- One-page output was an instruction/sample assertion rather than a checked-filing policy. The generic software base could pass document validation despite being two pages.
- A validation record did not bind the current policy or the presence/absence of optional article-digest evidence. A later file addition could change the evidence set without invalidating that record.

## Implemented checks

The source/PDF comparison now retains occurrence coverage, protects source negation and scope-qualifier counts (including staging, prototype, pretrained and independent), checks local contexts of numeric/alphanumeric-number tokens and reports unexpected extracted tokens or surplus word occurrences, even when those words already appeared elsewhere in the source. Changed number contexts, negation/qualifier loss, added text and substantial repetition loss block the text stage. Case, Unicode normalization, punctuation and line-break whitespace are handled by the existing normalization. These are relative source/PDF checks: they do not prove the source truthfully assigns a metric to an achievement.

The document policy now sets maxResumePages to 1. A resume with unknown or excessive measured page count cannot pass. Letter limits remain optional. The pdftotext path also reads pdfinfo when available, rather than dropping page metadata; missing required metadata blocks instead of guessing.

Version 2 manifests bind the exact document policy and complete current candidate-evidence set, including optional project-digest addition/removal. The verifier independently checks the new result fields, page bounds, policy fingerprint and required stages. Version 1 records need fresh validation; they are not silently treated as passing newer checks. Old source/PDF files are not deleted or rewritten.

## Actual verification

- Seven new regression cases cover count reassignment, negation loss, extra text/short terms, repetition loss, normalized line breaks, unknown/overflow pages, changed policy/evidence and incomplete/old manifests.
- Full Jobs suite: **2,243 passed, 0 failed**.
- All three existing tailored samples were revalidated with version 2. Source/PDF facts pass; distinct and occurrence coverage are 100%; no changed numeric contexts, missing negations or unexpected tokens. Their source and PDF hashes are unchanged.
- Actual checked filing was replayed in disposable stores with the current one-page policy. Valid version 2 records file successfully; old version 1 records and changed PDF bytes are refused.
- A real two-page PDF was compiled by inserting a page break into a temporary copy of the backend sample. Source facts, extracted-PDF facts and text checks passed; page policy correctly blocked final validation. The temporary source/PDF was removed.
- The generic software base remains honestly reported as two pages and filingReady false until relevant content is selected. The three posting-specific samples remain one page.

See hardening validation (owner-only, not in this copy), filing evidence (owner-only, not in this copy) and the refreshed sample manifests. `node personal/owner/tailoring/revalidate.mjs` refreshes manifests without rebuilding résumé files.

## Limits

The comparison is not a semantic entailment model, employer ATS certification, layout checker or signature. An incorrect claim already in both source and PDF can still pass; the lexical source-to-master metric-context limitation remains. Exact approved selection and ownership review remain necessary. Numeric-context or unexpected-token flags can reflect extraction/reading-order problems and require inspection rather than an accusation of fabrication.

Manifest invariants do not isolate a same-user process or authorize submission. No existing owner application store, letter, form, Send action or phone workflow was exercised. Independent human matching validation and complete worker testing remain separate work. Different laptop paths or changed evidence/policy require regenerated validation.
