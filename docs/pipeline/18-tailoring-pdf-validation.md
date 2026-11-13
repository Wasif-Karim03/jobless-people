# Tailoring and final PDF validation — 2026-11-11

Three real-posting samples now exercise JSON selection → LaTeX → Tectonic → extracted PDF facts/text → visual/link review → checked filing in disposable stores. See the sample workspace (owner-only, not in this copy). No owner applications were created or submitted; reviewed master résumé facts and the phone UI are unchanged.

## Compiler and layout

Installed the official Apple Silicon Tectonic 0.17.0 binary in ~/.local/bin, checking the release asset SHA-256 against publisher metadata. tools/install_tectonic.py reproduces the user-local installation without an administrator or a shell installer. The first compile populated its TeX package cache.

Added the named navy LaTeX template rather than replacing the shared standard fallback. Personal setup selects navy, includes the approved summary and preserves Summary → Skills → Experience → Projects → Education → optional Leadership & Awards. The builder escapes summary text; absent summary headings disappear safely. Tables wrap long roles/education instead of extending off the page. Body font stays 10pt; left/right margins .60in and top/bottom .46in follow the existing approved personal style. Inherited instructions that forbade the approved sections were corrected.

The software base payload compiles to two pages before selection. It is not a submitted or ready-to-upload résumé. All three posting-specific samples fit one page through relevant content selection. Their full résumé wording remains backed by the approved master; edited generic base inputs are not automatically promoted into new applicant facts.

## Defects found by real compilation

1. **Visible-text comparison counted TeX machinery.** The old validator treated package names, font dimensions, color identifiers, macro definitions and hidden URL destinations as expected résumé text. It falsely blocked a valid PDF. A constrained visible-text projection now handles this pipeline's generated LaTeX body and excludes those nonprinting arguments while preserving displayed candidate content, escaped characters and numeric claims. Independent source/PDF fact checks remain in force. Regression tests still block missing résumé counts. This is not a general TeX interpreter; unusual hand-written TeX needs separate inspection.
2. **Compressed PDF page counts were absent.** Tectonic uses compressed PDF objects that the plain-byte /Type /Page fallback can miss. On macOS, compilation now tries PDFKit page counting before the legacy plain-object fallback when pdfinfo is absent. All sample page counts are verified as one; the generic two-page base is reported honestly.
3. **Template test coverage assumed a single layout.** Registered navy in the shipped-template matrix, with populated/empty-section checks. Skills sits before Experience in navy, so its safe boundary is the next section rather than the terminal sentinel. Tests cover both layouts without weakening the standard template's end-sentinel behavior.

## Document and filing evidence

The samples target Amazon Robotics Early Career, Aurora Perception and WHOOP Backend Growth. Official text was refreshed; only metadata/hashes are retained. Exact claim-ID selection maps and source/PDF manifests are saved under personal/owner/tailoring. Source and extracted-PDF facts pass; visible distinct-term retention is 100% with no missing numbers in all three. The local structure advisory reports no issues. Keyword absence remains visible: unsupported object tracking, model training, CUDA, Kafka and AWS are not inserted merely to match postings.

Each PDF was visually inspected and checked for bounds, one-page length and the actual email/GitHub/LinkedIn annotation destinations. This is independent of the lexical token comparison. The source validator does not claim to prove arbitrary ATS parsing or geometric reading order.

The real filing command was tested with disposable stores using current source facts and document policy. Missing validation was refused; JSON/TeX plus validated PDF filed successfully; modified PDF bytes were refused and the prior copy remained unchanged. No employer interaction, grant or Send action was performed.

Final full Jobs suite: **2,236 passed, 0 failed**. This includes the new visible-text/navy checks and the expanded shipped-template matrix. Source inventory/link checks and unchanged original résumé checksums are verified before commit.

Follow-up: [PDF validation hardening](19-pdf-validation-hardening.md) now binds number context/negation, word occurrences, current policy/evidence and a one-page filing limit. Version 1 sample records were regenerated as version 2 without changing their PDFs.

## Remaining limits

- These are agent-selected test samples using actual build/validation/filing paths, not a complete autonomous companion/phone hunt. Pairing and runtime worker setup remain separate.
- All postings still need role-specific qualification, sponsorship and freshness review. Amazon's date is unknown; Aurora's tracking/C++/tenure evidence is unresolved. PDF success is not application eligibility.
- Exact approved selection avoids introducing new bullets in this test. The shared lexical fact gate is not full semantic proof or a guarantee against an agent reassigning an allowed count.
- No letter, application form, upload or submission was tested. No hiring probability follows from these checks.
- Existing reviewed personal PDFs remain unchanged; navy LaTeX is a separate renderer with a similar visual design, not a byte-for-byte reproduction.

Reproduce via the sample workspace commands. On another Mac regenerate manifests against installed evidence and current document bytes. Raw employer descriptions, compiler binaries and TeX caches stay outside Git.
