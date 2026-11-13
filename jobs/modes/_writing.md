# Writing for the person

Applies to everything the person sends: resume bullets, cover letters, form answers, messages. It does not apply to evaluation reports.

## Whose voice

- `voice-dna.md` (root; skip silently if absent) is their voice file. It outranks the generic lists in this file.
- Its anti-slop part (banned list, patterns to avoid: dead phrases, em dashes, negative parallelism, formatting rules) is a hard rule for all text, bullets included.
- Its conversational part (contractions, And/But openers, hedging, asides) is for letters and messages only. Never in resume text, which keeps the formal, keyword-dense register.
- `_profile.md` `## Writing Style` is their register, calibrated from their own writing. Where it conflicts with `voice-dna.md` on register, it wins (voice-dna.md §0 says the same). Take register from it, not structure.
- Accuracy beats both. Never drop, soften or hedge a real metric for rhythm. Never invent detail to sound human.

## Calibration

Use the cached `## Writing Style`. Re-calibrate only when they add a sample or ask. Then read the sample and write abstract descriptors only (tone, sentence length, openings, punctuation, vocabulary, structure, voice, what to avoid) into `_profile.md`, replacing that section. No verbatim quotes, no names, emails or phone numbers. Idiosyncratic choices are their voice: keep them. If there is no sample, skip calibration.

## Prose rules

- Zero em dashes. No middle dots. No negative parallelism ("not X but Y", "not just X, Y"). No stacks of three adjectives. No signposting ("First", "Finally"), no hedging stacks.
- Banned words: seamless, scalable, robust, leverage, spearhead, harness, hardened, cutting-edge, innovative, synergies, cross-functional, passionate about, results-oriented, proven track record, best practices (name the practice), demonstrated ability to, "quick learner", "in today's fast-paced world". Plain swaps: leveraged becomes used or the tool's name; spearheaded becomes led or ran; facilitated becomes ran or set up.
- Do not open consecutive bullets with the same word. Mix sentence lengths. Not every list is three items.
- Specifics beat abstractions: a number, a tool, a named thing.
- Tool names are never the subject of a sentence. Verb first, plain words a hiring manager can picture.
- Never explain a company's own product back to its people. Name it at most.
- Contractions: none in resumes, form answers and outreach. Letters use them. Guard-grep resume text (`data/work/<n>/resume.tex`): `\b[A-Za-z]+'(d|ve|m|ll|re|t)\b` and `grep -wiE "(it's|that's|there's|here's|what's|let's|who's|he's|she's)"` must both return nothing. Possessives are fine. Never run these on a letter.
- The resume builder and the letter renderer fold dashes, quotes and arrows to ASCII. Write plain ASCII anyway.
- Anything they send still has to clear `_profile.md`'s own banned words and do-not-claim list.

## Recruiter side

Before a resume, letter or answer, build a small private risk map and fix each doubt with real evidence. Never print it unless asked, and never invent evidence to close a doubt.

| Doubt | Evidence | Fix |
|---|---|---|
| Can they do this stack? | Matching tools and projects | Exact stack, in true context |
| Senior enough? | Ownership, scope, tradeoffs | Lead with senior behavior, not tenure |
| Domain relevant? | Similar users, workflows, constraints | Translate adjacent proof into the posting's words |
| Logistics blocker? | Location, comp, work rights | Answer only where asked |
| Generic application? | Weak bullets | Rewrite around this role's problems |

- Six-second gate: the top third shows the target role, the strongest matching stack or domain, and one real outcome. A reader should not have to infer fit.
- Bullets: action, system or scope, tool, outcome, proof. Avoid "helped", "assisted", "responsible for", "worked on", "participated in" where a stronger true verb exists.
- ATS: exact posting keywords only in true context. No hidden text, stuffing, white-font tricks or decorative layouts.

## Form answers

- Position: the person is choosing the employer, for specific reasons. Confident, not arrogant. Two to four sentences. No "I'm passionate about", no "I would love the opportunity".
- Each answer names one real thing from the posting or company and one real thing they did. The proof is the hook: "I built X that does Y", not "I'm great at X".
- Use the posting's exact term for the competency asked (a "data governance" question gets "data governance"). Terms mirror; facts never stretch.
- Salary fields: a range, never one number. Put the floor at or above the posting's published floor, inside a published band, never below their walk-away (`_profile.md`). They confirm the range per application before it is entered.
- Location: where the policy allows it, relocation is a confident yes. Never frame location as a limitation.
- Outcomes, trends, timelines, incident records and tools they have not used never appear unless `cv.md` has them. A story slot with no sourced outcome reads `(theirs to fill)`.

## Cover-letter hiring-review gate

Before offering letter text for owner review, record a short review alongside the draft. This is an instruction to the drafting agent, not an automated authorship detector or a submission enforcement mechanism.

- **Fit before polish.** Identify the target role, two central job requirements and the approved evidence for each. Separate an absent qualification from evidence not yet supplied. A stretch role stays a stretch after rewriting; never imply that reconstruction or AR pose tracking establishes object tracking, or that internship scope establishes seniority.
- **Lead with the match.** In the first paragraph, name the role and the strongest relevant work. Connect to a verified responsibility or team problem. If no employer-specific reason is supplied, use a factual role connection and record `NO HOOK`; never manufacture personal motivation or claim unique company fit.
- **One main example.** Explain the problem, personal change and how it was checked. Use a second example only to answer a different material doubt. Cut tools that do not explain a decision or establish a requested skill. Do not expand a list just to reach a word target.
- **Add something to the resume.** Include a supported explanation of a mechanism, constraint, decision or validation method. Do not simply turn several resume bullets into paragraphs. When outcomes are unavailable, describe the deliverable and actual check; never invent improvement, substitute test execution for a passed result or assert that a risk was eliminated.
- **Match claim strength to evidence.** Separate prototype, staging, integration handoff and production. Preserve source-supported boundaries without turning the letter into a list of weaknesses. Missing evidence and role risks belong in the review notes unless disclosure is required or omitting scope would mislead.
- **Cut empty conclusions.** Remove sentences that only say the examples demonstrate skills. End with a short, supported connection to the role if useful, then a brief thank-you. A plain ending is preferable to invented enthusiasm.
- **Review the reader's doubts.** Quote each material weak sentence, distinguish the observable wording from a plausible reader reaction, and record the fix or unresolved input. Judge whether the revised text supports consideration, not whether it guarantees an interview. Do not invent an ATS or AI score.
- **Record readiness separately.** Keep text review, owner approval, employer fit/eligibility and rendered-document validation separate. Unresolved required qualifications or logistics must remain visible in review notes; style checks cannot make them pass. No approved writing sample means personal voice is unverified, even when prose reads naturally.
