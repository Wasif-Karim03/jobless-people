# Resume parsing, matching, rendering and cover letters

## Four different problems

A parser extracts what a document contains. A schema checks shape. A fit scorer compares candidate evidence with a posting. A renderer prints a layout. A writing pass improves prose. Treating one numeric “ATS score” as proof of all five leads to bad design decisions.

## Resume Matcher: useful separation and verified edits

[Resume Matcher](https://github.com/srbhr/Resume-Matcher) is a strong source-level reference for our writing/review work. The selected code includes deterministic ATS components, resume preservation, writing quality, a bounded critic/rewrite loop and keyword forcing. At the pinned revision the ATS breakdown uses keyword match 40%, skills coverage 20%, title 15%, section completeness 15% and date consistency 10%, redistributing unavailable components. It excludes hidden/condensed content appropriately instead of scoring fields that never reach the PDF. [ATS code](https://github.com/srbhr/Resume-Matcher/blob/950b700b3cc84ba8543e954d4212d7c375b09a27/apps/backend/app/services/ats.py).

The writing loop combines deterministic findings with an AI critic, requests structured diffs, checks each proposed edit and rejects problematic rewrites. `fact_violations` checks added and dropped numbers, fact-like terms and known skills, with explicit allowed additions. This is more appropriate for our use than a one-way check for lost tokens. It still cannot establish semantic entailment of every rewritten claim. [Writing loop](https://github.com/srbhr/Resume-Matcher/blob/950b700b3cc84ba8543e954d4212d7c375b09a27/apps/backend/app/services/writing_loop.py), [quality checks](https://github.com/srbhr/Resume-Matcher/blob/950b700b3cc84ba8543e954d4212d7c375b09a27/apps/backend/app/services/writing_quality.py).

Its literal title/keyword incentives must remain subordinate to truthful history. We should not rewrite an old job title to match a posting because that improves a score. A recent sampled issue reports a hung fallback PDF renderer; that is an unverified upstream report and a useful failure fixture, not a reproduced defect in our app.

## RenderCV: the current renderer is Typst

[RenderCV](https://github.com/rendercv/rendercv) validates structured CV input and renders through templates into Typst and other outputs. The inspected PDF/PNG path uses `typst` compilation and bundled font support. Do not describe today's code as merely a LaTeX template wrapper based on older recollection. Schema models distinguish CV sections/entries and design/settings. [PDF path](https://github.com/rendercv/rendercv/blob/1d4b87bc427e4cf61c0ef49623c971b0e2224708/src/rendercv/renderer/pdf_png.py), [CV model](https://github.com/rendercv/rendercv/blob/1d4b87bc427e4cf61c0ef49623c971b0e2224708/src/rendercv/schema/models/cv/cv.py).

For us, its value is reproducible data→document rendering, validation errors, typography/language coverage and potentially simpler renderer setup. Adopting it requires an explicit adapter from our `resume.json`, document-output tests and a deliberate change to the current LaTeX-only mode. Renderer quality does not create truthful content. Test actual PDF text order, character retention, links, page count and multiple languages with our files before choosing it.

## Reactive Resume and OpenResume

[Reactive Resume](https://github.com/reactive-resume/reactive-resume) now has a broad monorepo, not just the old standalone resume editor. Selected schema/PDF-score files show typed sections, structured cover-letter data and actual PDF check aggregation. Blockers cap the overall parseability score; tips do not inflate/deflate it; repeated symptoms are not necessarily counted as independent defects. This is a useful distinction from keyword match. [PDF score](https://github.com/reactive-resume/reactive-resume/blob/fed8ab5aa02248b6d2198757d4608cf6a700aedf/packages/resume/src/ats-pdf/score.ts), [resume schema](https://github.com/reactive-resume/reactive-resume/blob/fed8ab5aa02248b6d2198757d4608cf6a700aedf/packages/schema/src/resume/data.ts).

We would study contracts and PDF round-trip ideas, not replace the approved native frontend with this web/mobile product. The sampled issue list includes localized-date and hidden agent-directed-page-text reports; they were not reproduced, and no entire server/UI security review was done. Reuse should be limited to a deliberately reviewed component.

[OpenResume](https://github.com/xitanggg/open-resume) provides a transparent heuristic parser: PDF text items → lines → sections → feature-scored profile/experience/education/projects/skills extraction. The source explicitly limits the parser to single-column English resumes. Its React PDF views are useful output references. [Parser](https://github.com/xitanggg/open-resume/blob/4f8255a2c763479837f69f1dccf2a3338730cd79/src/app/lib/parse-resume-from-pdf/index.ts). This makes a good baseline for a known supported format; it is not robust arbitrary document understanding. The GitHub license label is AGPL-3.0 and last-push snapshot is older than several alternatives.

## Schemas, templates and document ingestion

[JSON Resume schema](https://github.com/jsonresume/resume-schema) and [CLI](https://github.com/jsonresume/resume-cli) are useful interchange references, but both repositories are archived at this snapshot. A portable vocabulary can still be valuable; don't choose archived tooling as an unexamined new runtime dependency.

[Awesome-CV](https://github.com/posquit0/Awesome-CV) and [sb2nov/resume](https://github.com/sb2nov/resume) are layout/template references, not profile verification or tailoring engines. Awesome-CV's license label is LPPL-1.3c. Test the exact compiled output rather than extrapolating universal ATS compatibility from screenshots.

[Docling](https://github.com/docling-project/docling) is a broader document/OCR ingestion candidate for future imports; [pyresparser](https://github.com/OmkarPathak/pyresparser) is an older NLP/entity-extraction baseline. These are documentation-level comparisons here. A parser's extracted dates, skills and employer names must become proposed facts for confirmation, never silently approved CV truth.

## Dossier: unit-level evidence flags

[Dossier](https://github.com/AienTech/dossier) is a useful end-to-end comparison. Selected generation tasks emit document units; `guardUnits` attaches unverified facts to individual pieces instead of just returning a green/red document. Its source builds facts from profile sections, candidate facts, derived experience and posting content, then recognizes numbers/capitalized names/acronyms/credentials. [Fact guard](https://github.com/AienTech/dossier/blob/6773f4886415b0600ec1f40b5367a816a2a74593/src/lib/ai/fact-guard.ts).

The important limitation is trust-domain mixing: a number or skill occurring in the **posting** is not by itself evidence the **candidate** achieved it. A source occurrence guard is not role-aware claim validation. Unit flags are worth learning from, while our approved-CV facts should remain separate from job requirements and company facts. Its AGPL label also requires deliberate reuse review.

## Cover-letter technique: evidence and voice first

[Job Application Toolkit](https://github.com/mcmespinaa/job-application-toolkit) separates a master CV, experience bank and voice notes from intake/per-application work; its application/export/slop-proof instructions describe factual grounding, missing information and final prose review. This is a close match to the missing “specific substance in the person's voice” layer. [Application instructions](https://github.com/mcmespinaa/job-application-toolkit/blob/6de21fa6273af75c62916dda8194a6f061069c8f/plugins/job-application/skills/job-application/SKILL.md), [experience bank](https://github.com/mcmespinaa/job-application-toolkit/blob/6de21fa6273af75c62916dda8194a6f061069c8f/plugins/job-application/templates/00_master/experience-bank.md). Prompt structure and workspace organization are the evidence; this review did not execute its DOCX export scripts.

[resume-tailor](https://github.com/Waaangjl/resume-tailor) studies an adjacent approach: existing LaTeX bullet structure, extracted personal style, role-tagged stories, letter generation and render/refit loops. Its prompts insist on retaining titles/dates/count of bullets and approved facts, and draft stories with placeholders when uncertain. This is a useful concept reference, but GitHub did not identify a license and no LICENSE was found in the inspected tree. Its prompt prohibition on invented metrics is not a hard semantic checker. [Prompts](https://github.com/Waaangjl/resume-tailor/blob/975f7229e1cbc7c3ea8cee92e1e15a173f3ddf74/prompts.py).

[JobApply's letter agent](https://github.com/romit-23/jobapply/blob/de37ea55b566d076433d41d84f4f1f186b8c724c/jobapply/agents/cover_letter.py) demonstrates structured letter fields and bounded context. [CV Cover Letter Optimizer](https://github.com/Joulessss/cv-coverletter-opt-claude) offers job/academic/freelance track-aware policy. Older [Cover-Letter-Generator](https://github.com/qqqstuv/Cover-Letter-Generator) and [CoverLetterGenerator](https://github.com/daveshap/CoverLetterGenerator) are historical minimal baselines, not modern provider or quality assurances.

A sensible adaptation for us is: approved facts/story IDs → requirement-to-evidence plan → draft with source references → targeted critique → fact/scope check → configurable style lint → owner review → versioned render. No new story, metric or responsibility should be invented just to satisfy an “impactful result” rubric.

The subsequent [direct comparison](06-comparison-with-our-pipeline.md) confirms that our existing resume mode already contains a story bank in `_profile.md`, voice guidance, sourced hook research and an anti-repetition policy. The opportunity is stronger structured evidence and executable enforcement, rather than introducing these techniques from scratch.
