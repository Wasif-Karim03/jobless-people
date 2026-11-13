# Resume and letter

Build one tailored resume (and its letter) for one job, `<n>`. Read `modes/_shared.md`, `modes/_writing.md` and `modes/_profile.md` first. The resume is LaTeX only. There is no HTML resume path.

## Before you start

- Read `node bin/job.mjs show <n>`, `data/jobs/<n>/report.md` and `data/jobs/<n>/posting.md`. No posting means stop and say so: never write for a posting you have not read.
- The report's Legitimacy is Suspicious: build nothing. `node bin/job.mjs note <n> "no resume: legitimacy Suspicious"` and stop.
- The report's `hard_stops` quotes a stated citizenship requirement the person does not meet (`location.authorized_in` and `location.visa_status` in `config/profile.yml`) or a citizen-only clearance as a must (TS/SCI, Secret, "access to classified information"): build nothing. `node bin/job.mjs note <n> "held for them: <the quote>"` and stop; the person decides. "Preferred" or "ideal", "U.S. person", a citizen-or-resident requirement and Public Trust are not gates: build as usual.
- You are called for jobs at or above the resume bar (`auto_pdf_score_threshold` in `config/profile.yml`, default 3.0). Below it, build only if the person asked.
- Work in `data/work/<n>/` (`mkdir -p`). Nothing under `data/jobs/` by hand.
- Each job is its own folder, so a second job at the same company is no race. Rebuilding overwrites that job's own files.

## Steps

1. **Read** `cv.md` and `article-digest.md` as the only facts. Take 15 to 20 keywords from the posting (the report ends with a list).
2. **Tailor from this posting only.** Never from a master prompt or an earlier application.
   - Find the governing constraint (the line that anchors or inverts the framing) and list every minimum and preferred qualification as a numbered line.
   - Map each line to one real piece of work from the sources of truth. Reject off-target evidence. Mark unmet lines uncovered: silence, never a made-up claim and never a self-declared gap. Name them as the gaps in your last line. De-emphasize what the posting says it does not want.
   - Build the private risk map and the six-second gate (`_writing.md`). Use the approved section organization and selected template from _profile.md. If it includes a summary, select its approved role-specific wording; otherwise framing lands in the first relevant bullet and project choice. Decide that bullet now.
   - The posting asks for more than a resume and letter (writing samples, a portfolio, references): say so in your last line. Do not draft them.
3. **Choose content.** Select, never rewrite.
   - `cv.md` holds approved bullets, each tagged for a track (`[core]`, `[data]`, `[web]`, `[ops]`, `[people]`, `[frontend]`, `[swe]`; `[ref]` lines are facts for forms and are never rendered; the set is `TRACK_TAGS` in `lib/cv/track-tags.mjs`). Pick by tag and relevance, then copy verbatim. `_profile.md` says which set each employer and project uses for each kind of role.
   - The only edits allowed: put the posting's exact term in place of a synonym already in the bullet ("LLM workflows with retrieval" becomes "RAG pipeline design" when the posting says RAG); swap an opening verb for a plain one of the same meaning to fix a repeated opener. Never a new claim, number, scale, tool, descriptor, date or location, and never a grander verb than what they did.
   - For each edited claim, save its original and replacement in the work folder and run `node scripts/cv/review-writing.mjs revision <before.txt> <after.txt> --genre resume`. A block means retain the original or obtain explicit factual review; never keep rewording to evade the checker. This conservative English guard supplements the source fact gate. It is not semantic proof and can hold legitimate edits for review.
   - Top 3 to 4 projects. Awards only if `cv.md` has an Awards section that supports the role; otherwise omit the key.
   - Order each entry's bullets as one chain, each picking up from the one before, and never refer to something the page has not introduced. Drop a bullet whose setup is out.
   - Technical Skills: 3 to 5 categories from `cv.md`'s skills inventory, posting keywords first, only skills `cv.md` names or their work in it shows. Items `_profile.md` lists as unconfirmed never appear.
   - Optional summary, leadership/awards, GPA and honors follow the approved personal layout policy and supported source facts; do not invent or hide facts to fill a slot. Work authorization and spoken-language answers stay in forms unless the owner explicitly requests otherwise. Location and work rights belong in forms, not the resume.
4. **Write the payload** to `data/work/<n>/resume.json` (schema below). Emit JSON, never LaTeX. Name, contact and links come from `config/profile.yml`; the contact-line form and the page-fit numbers are in `_profile.md`.
5. **Build:** `node scripts/cv/build-cv-latex.mjs data/work/<n>/resume.json data/work/<n>/resume.tex`. It escapes LaTeX and folds to ASCII, and exits non-zero on an unresolved placeholder. Review repeated-opening warnings as style advice. Preserve approved factual wording rather than inflating verbs to eliminate repetition.
6. **Fact gate (hard):** `node scripts/cv/verify-cv-facts.mjs data/work/<n>/resume.tex`. Do not compile a resume that fails. Remove the invented claim. If the claim is true and `cv.md` lacks it, stop and tell the person: `cv.md` is theirs. Never reword until the checker stops seeing it.
7. **Compile:** `node scripts/cv/generate-latex.mjs data/work/<n>/resume.tex data/work/<n>/resume.pdf`. It needs `tectonic` or `pdflatex`. Its JSON carries `pages`, `compiled` and `compileError`. Read `pages`: the target is one page, and a second page means cut bullets or roles, never shrink margins. `compiled: false` means no PDF; fix the payload or escaping named in `compileError`. CJK text is not supported on this path: it stops, so say so. For the approved one-page personal format, require a measured page count of one before filing; cut less-relevant content and rebuild if it overflows, rather than shrinking font or margins. An unknown page count is not a one-page pass. With no engine at all, file the `.tex` and `.json` and say the PDF is missing.
8. **ATS check:** `node scripts/cv/verify-ats.mjs data/work/<n>/resume.tex --keywords "<k1,k2,…>"`. Advisory, never a gate. It scores 0 to 100 on selectable text, standard headings, contact in the body, single column, no images, encoding and hidden text. Fix any `critical` issue. Keyword coverage is reported, not scored.
9. **Guard-greps** on the `.tex` (contractions, em dashes, middle dots, banned words; `_writing.md`) must come back empty.
10. **Read the rendered page top to bottom** before you file it. Anything not in `cv.md` is not on the page: a layout slot is never permission to invent a fact.
11. **Validate and file:** `node scripts/cv/validate-document.mjs resume data/work/<n>/resume.tex data/work/<n>/resume.pdf data/work/<n>/resume.validation.json`. It checks source facts, actual extracted PDF facts/text, word occurrences (including additions), numeric context, negation and scope qualifiers and the configured page limit. Version 2 binds the complete current evidence set, validation policy and artifact bytes; version 1 records require regeneration. Missing extraction or warnings block this checked filing path; resolve them, do not label them passed. File JSON and TeX with `job file` as before, then `node bin/job.mjs file <n> resume data/work/<n>/resume.pdf --validation data/work/<n>/resume.validation.json`. This checkout's `config/document-policy.json` requires that manifest for PDFs. Any changed source/PDF/evidence requires validation again. Read advisory style findings and inspect the page; extraction does not prove visual order or link correctness.
12. **Letter** (below), when the job scores 3.8 or higher.
13. **Last line:** `#<n> Company: resume <pages>p, ATS <score>/100, gaps: <list or none>; letter: <filed | text only | none>`.

## Payload

```json
{
  "name": "Jane Smith",
  "summary": "Optional source-supported summary when approved by the personal layout policy",
  "contact_line": "City, ST | +1 555 555 0100",
  "email": { "url": "jane@example.com", "display": "jane@example.com" },
  "portfolio": { "url": "https://example.dev", "display": "example.dev" },
  "linkedin": { "url": "https://linkedin.com/in/jane", "display": "linkedin.com/in/jane" },
  "github": { "url": "https://github.com/jane", "display": "github.com/jane" },
  "education": [
    { "institution": "University", "location": "City, ST", "degree": "B.A. in Computer Science", "dates": "2022 - 2026" }
  ],
  "experience": [
    {
      "company": "Company", "role": "Job Title", "location": "Remote", "dates": "June 2022 - Present",
      "bullets": ["Bullet with the posting's term", "Result with **emphasis** on the number"],
      "subroles": [{ "role": "Intern", "dates": "June 2021 - Aug 2021" }],
      "links": [{ "url": "https://example.com", "display": "example.com" }]
    }
  ],
  "projects": [
    {
      "name": "Project", "url": "https://github.com/jane/project", "context": "Stack line", "dates": "2025 - Present",
      "links": [{ "url": "https://example.com", "display": "example.com" }],
      "bullets": ["What it does and why it matters"]
    }
  ],
  "awards": [{ "title": "Award", "org": "Body", "year": "2021" }],
  "skills": [{ "category": "Languages", "items": "Python, JavaScript, C++" }]
}
```

- Order follows the selected template and approved personal layout. The standard fallback is Experience, Projects, Education, optional Awards, Technical Skills. The personal navy template uses Summary, Skills, Experience, Projects, Education, optional Leadership & Awards. A section with an empty or missing array disappears, header included. Never drop Experience to hide a gap.
- Header: name, then one contact line. A `portfolio`, `linkedin` or `github` with no URL disappears with its separator.
- Experience is role-first: the builder renders title in bold and the employer in italics from `role`, `company`, `dates`, `location`. `subroles` stack extra dated titles under one employer (an internship that became a job). `experience[].links` sit on the employer row and add no height. `projects[].links` make their own italic row and turn the project name plain bold; without `links`, `url` makes the name a link.
- Wrap a span of a bullet in `**…**` for bold (bullets and `education[].coursework` only; elsewhere `**` prints literally). A bold span cannot contain `*`. Bold orders attention, it adds no claim.
- A leading track tag on a bullet is stripped, but only from the closed set in `TRACK_TAG_RE` in `scripts/cv/build-cv-latex.mjs`. A new tag in `cv.md` that is not in that set prints in the PDF and nothing warns you.
- `dates` use `-`; the layout renders an en dash. Bullets: verb first, complete and standalone, mostly two full lines (150 to 225 characters; up to 110 is one line; 111 to 149 orphans a word; never a third line). No pronoun chains between bullets. No two bullets on a page open with the same word.

## Letter

Every job scoring 3.8 or higher gets a letter, required or not, unless the posting says not to send one (their policy, 2026-11-05). Write the text to `data/work/<n>/letter.md` first. The person approves letter text before it is rendered; in a run with no one to ask, stop at the text and say `letter: text only` in your last line.

1. **Hook hunt** (about five minutes). Find one real thing about this role's own team, product or work to tie to their work. Look in this order: the posting's one concrete problem (context only, never quoted back); the product and its users; how they build (engineering blog, changelog, GitHub; for a bank the annual report's technology section, for an agency its modernization page, for a university its IT plan or library collections); the last 12 months of that team's own product (a launch, a migration, a new site). Keep one. Anything outside the role is too far and stays out: another team's or the research arm's study, firm-wide news or training, a vendor's customer story, an executive hire, a consulting firm's client, old news, the company's size or reach (their rule, 2026-11-05: "this is too far, we dont want things like this"). When in doubt, it's too far: NO HOOK. It needs a source URL, must be more than the posting's requirements read back, must fail the swap test (a competitor's name would not fit the sentence), and must connect to something they did. Write `data/work/<n>/hook.md`: the detail, its URL, how sure you are, the sentence it became, and the key sentence (step 2, paragraph 4) verbatim. When nothing passes, write `NO HOOK` there, use a factual connection between the role and approved experience instead (a personal reason only when supplied in the approved story bank), and say `NO HOOK` in your last line. Never fill the gap with something that sounds right.
2. **Shape.** Apply the cover-letter hiring-review gate in `_writing.md` and save the material findings with the draft. The model is the three letters in `_profile.md` (Your Letters): about 200 words (180 to 220), four short paragraphs.
   1. "I'm applying for the <role> role." Then the hook, with the company named in the third person, tied to their work at the level of the problem and sized honestly ("on a much smaller scale"). Never claim they did the employer's exact work.
   2. The lead example (`_profile.md` says which, by role): the problem, their personal change and the verified deliverable or result. Add enough mechanism or validation detail to explain the work; avoid reproducing a list of resume bullets. If no user impact was supplied, do not invent it.
   3. How they work: one source-supported decision or validation method. Include a personal belief only if supplied in the approved story bank. For AI-forward roles, make the boundary between existing models and their own implementation clear.
   4. The key sentence: why this next step, tied to something real in the posting or the company. Include logistics only if relevant and explicitly confirmed for this application. Never default to a two-week start date, local residence or a no-sponsorship statement; a missing or false config field does not establish those facts. Then "Thank you," and their name.
3. **Rules:**
   - If `config/story-bank.json` exists, validate it with `node scripts/cv/review-writing.mjs stories config/story-bank.json` and record the selected story IDs and hook URL in the work folder. Invalid or unapproved entries cannot be used. Otherwise retain the approved story bank in `_profile.md`; do not manufacture a replacement or owner approval. The structured bank records declared provenance and still needs real source/owner confirmation.
   - Every fact and every reason comes from `cv.md` and the story bank in `_profile.md`. Never invent enthusiasm, a feeling, a memory or a reason they did not give.
   - Never "you" or "your". Never "founder", and nothing about their background (`_profile.md`).
   - Never praise the company, explain its product to it, or read the posting's requirements back. One requirement met with proof is fine.
   - No self-describing adjectives (hard-working, passionate, uniquely qualified). "I believe" only for their own stated belief.
   - Numbers: at most two, only where they carry the point. No percentages.
   - Vary sentence shapes: no run of "X, so Y", no comma appositives, no gerund pairs, no three-item lists of their own, no em dashes. At most three "I" openers in a row.
   - Contractions on. Warm and plain; a notch more formal for banks and government.
   - Anti-template: the approved story-bank sentences and the logistics lines may repeat. Diff everything else against the five newest `data/work/*/letter.md`: eight words in a row in common means rewrite.
4. **Build:** copy `templates/cover-letter-template.html` to `data/work/<n>/letter.html` (never edit the template) and fill every `{{…}}` placeholder: NAME, CONTACT_LINE, CREDENTIALS_BLOCK, DATELINE, ROLE_TITLE, GREETING_BLOCK, OPENING, PROFILE_INTRO, ACHIEVEMENTS_BLOCK, PROBLEMS_BLOCK, CLOSING_BLOCK, LANGUAGE_CLOSING_BLOCK, SIGNATURE_BLOCK, FOOTNOTES_BLOCK. A block you do not use becomes empty; LANGUAGE_CLOSING_BLOCK is always empty. None may remain. Their letter design in `_profile.md` restyles the copy where it differs. `|` separators, never a middle dot.
5. **Render:** `node scripts/cv/generate-pdf.mjs data/work/<n>/letter.html data/work/<n>/letter.pdf --format=letter` (`--format=a4` outside the US and Canada). Letters only. Check it is one page.
6. **Validate and file:** `node scripts/cv/review-writing.mjs style data/work/<n>/letter.md --genre letter` produces advisory findings. Run `node scripts/cv/validate-document.mjs letter data/work/<n>/letter.html data/work/<n>/letter.pdf data/work/<n>/letter.validation.json`. File HTML first, then `node bin/job.mjs file <n> letter data/work/<n>/letter.pdf --validation data/work/<n>/letter.validation.json`. A failed/unsupported extraction or changed artifact cannot use the old manifest. Letter rewrites use the same per-claim revision check with `--genre letter`.

## Hiring-manager audit

Off by default. Run it only when the person asks, from the main session (a worker cannot start a reviewer). It asks whether the person who screens this would advance the resume; the fact gate cannot.

1. Research who screens the role with WebSearch and the company's own pages: public pages only, queries carry company and role terms and never their CV or name. Declare the tier: **A** a named person with 2 or more agreeing sources (persona from their cited background); **B** a named person, one weak source (their apparent function only); **C** nobody identifiable (a reviewer built from company size, team, the posting's reporting line and vocabulary). Never audit `cv.md` itself.
2. Brief one reviewer subagent with the posting, the numbered qualifications with what covers each (step 2), the numbered bullets, the persona, and their real scope with this line verbatim: "You may recommend cutting or reframing any bullet. You may never recommend a claim the source files do not support. If a requirement is unmet, say it is unmet."
3. It returns one row per bullet (`keep`, `cut`, `rewrite`, why, suggested rewrite) plus a scope read and a blunt "would I advance this to a screen?". State the bullet count first and require exactly that many rows. A review of a letter flags rule breaches only, never register.
4. Show the person the persona, tier, sources, table and verdict before any rebuild. The person chooses the rewrites; rebuild from step 4 and re-run the fact gate. Do not re-run the audit. Present it in chat; keep it only with `node bin/job.mjs note <n> "<verdict>"` if they ask.
