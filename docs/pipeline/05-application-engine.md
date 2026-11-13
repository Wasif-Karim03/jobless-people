# Application browser engine

## Entry points and operating model

The worker is a fresh Claude Code process guided by [morrow mode](../../jobs/modes/morrow.md). Node helpers manage browser observations, deterministic form operations and records. The model decides answers by meaning from the brief; it is not simply a rules-only autofill bot.

`form.mjs` is the main application command surface: `begin`, `brief`, `page`, `fill`, `press`, `replay`, `record`, `drop`, `finish`, `stop`, `ask`, `robot`, `gap`, `note`, `grant`, `outcome`, `use`. `account.mjs` owns password/mail/account-result operations. `jobs.mjs` exposes list, sheets, acts, fixes, answers and maintenance. Normal command completion, refusal/stop and broken execution have different exit/reporting paths; callers must read both exit code and JSON/plain output rather than infer success from any stdout.

## Begin and the brief

`form.mjs begin` resolves the numbered job into posting/application URL and fixed files, attaches to the slot Chrome and chooses the right tab. LinkedIn posting rows are redirected into a workflow that finds the employer posting, records `use`, then begins there. This is not LinkedIn Easy Apply automation.

Prepare's first begin starts a fresh agent page record. A repeat begin in the same worker run preserves it. `--here`, Fix and Send try to return to the existing tab; otherwise they open a suitable prior form URL or the start. Stored CDP target ID is preferred over guessing the newest tab. Begin closes other tabs **within that slot**, because browser tools otherwise risk acting on the wrong tab.

The printed brief combines selected profile blocks, approved CV on request, global answers/rules, per-job kept answers, actual upload paths, site/ATS lessons, account metadata, recent steps, notes, denials and ask answers. It consumes unused Allow records for a fresh run. SSN/birth-date-looking profile lines are filtered. That regex is not a general personal-data scrubber; much of the brief intentionally contains identity/work details.

`siteBlock` reads employer host files and parent-domain/ATS notes. A learned lesson persists across later applications; a mistaken or malicious lesson can also propagate unless reviewed. `gap` writes a helper failure note rather than turning every helper limitation into a question for the owner.

## Page observation and filling

| Module | Technique |
|---|---|
| `scan.mjs` | Enumerates visible controls, shadow DOM, accessible/associated/nearby labels, required hints, options, custom role groups, alerts, headings, buttons and generated stable-in-page IDs |
| `sites.mjs` | ATS-specific frame/form URL/marker/next-button and outcome heuristics; generic fallback |
| `fill.mjs` | Resolves a control by ID or label/kind; handles text/rich text, select/combobox, radio/checkbox groups, Workday dates, files; types with event-compatible methods and reads back actual values |
| `press.mjs` | Identifies forward/submit-like controls, refuses helper-driven final submit, detects page change from signatures rather than one fixed sleep |
| `robot.mjs` | Observes CAPTCHA/robot states and bounded waiting; does not claim to solve them |
| `record.mjs` | Keeps per-page observations, updates rerecorded pages, aggregates the final fill and emits events |
| `replay.mjs` | Matches recorded pages/controls to current form; prefers approved Send answers; stops on missing/new/refused/changed/unknown pages |

On a normal page the agent calls `page`, batches answers into `fill`, and optionally requests one forward press. A fill records what the browser read back, including failures. It is not enough for a setter API to return without throwing. Unsupported controls can be handled through permitted browser tools followed by an explicit `record`.

Label normalization/fuzzy matching is useful for slightly reworded questions but can conflate different meanings. `keptFor` includes an exact match, at least five meaningful-word near matching, an 80% overlap requirement, conflicting-answer tie refusal and a negation guard. Other helpers such as `sameQuestion` use different normalization/containment logic. Do not assume one fix covers every matching path.

Read/record model assumptions still matter: `record` accepts the agent's supplied answers and source/unsure labels, and `finish` requires recorded pages but does not independently prove that every real browser page was fully completed up to a true final Submit. Some completeness and uncertainty judgments remain the model's responsibility.

## Answer provenance and review

Sources distinguish profile, learned/global answer, retained form value, consent, owner answer and drafted/guessed answer. A forced choice or guess should be marked unsure. `questionsV8` adds the fields the original UI needs: Unsure, Fixed/Was, owner wording, accepted browser representation, notes and tidy marks.

The phone can edit answers, attach per-answer or whole-application notes and Remember choices. Confirm validates the prior sheet hash and saves typed changes. Send back snapshots previous answers (`wasOf`), clears confirmation, records open notes and schedules Fix. `fix` changes one answer and explicitly marks it changed; `fixed` closes notes and marks actual differing values as Fixed, rather than making rerecording alone look like a revision. Text-only answer fixes can avoid a browser run; whole-application work may require Chrome.

Global saved answers are a separate store. The weekly Tidy agent proposes near-duplicate merges; `applyTidy` applies IDs under a lock and keeps undo provenance/no-merge keys. The **semantic rule** that values must agree and rules must not be rewritten is in the prompt; `applyTidy` itself can accept supplied name/value changes and does not prove semantic equivalence.

## Human asks

An ask is a persistent workflow stop, not an interactive conversation while a worker keeps running.

| Ask/state | Owner action | Resume behavior |
|---|---|---|
| `allow` | Allow once, optional remembered own-sign-in permission; or Deny with alternative | Mac writes permission result then schedules fresh appropriate piece |
| `robot` | Complete challenge via local view/computer, then Did | Preserve tab/slot if possible; new worker continues |
| `answer` | Review proposal/context/why and provide required answers | Kept as owner's answers; selected values can become global answers |
| `stuck` | Retry, inspect, or mark sent by hand for unconfirmed submit | Retry resets uncertainty/refusal state; sent-by-hand requires pending submission |

Ask IDs prevent answering an obsolete waiting step when supplied. Questions are clipped/bounded; `form ask answer` requires proposed answers, not a blank handoff of all reasoning to the user.

## Accounts, uploads and mail

`account.mjs` reads one application password from macOS Keychain under legacy service `career-ops-apply` and candidate-email account. Interactive setup uses a hidden dialog/stdin so the value is not intentionally put in CLI argv/logs. The current design reuses a password across job sites; it is not a per-employer credential vault.

`typePassword` checks full HTTPS URLs of both the page and exact frame before typing, confines selection using expected job hosts and handles sign-in refusal/robot/verification outcomes. `sameSite` is an approximate registrable-domain rule plus broad ATS-family allowances, not a public-suffix/tenant-isolation proof. Account buttons can be named explicitly; deciding that a button belongs to an account step rather than application submit remains significant.

`uploadFile` resolves real paths, requires job-owned source files, creates a per-job temp copy with candidate-friendly name (`Name_Resume.pdf`, `Name_Cover_Letter.pdf`) and supplies that to the browser. `confinedUpload` allows real paths in job or upload-copy roots. Upload copies, source files and recorded path/hash are different objects; cleanup/provenance should consider all of them.

Mail is bridged because the worker does not directly receive the IMAP password. Node writes `data/morrow/mail/N.want.json` with a bounded time range; the companion's reader uses Gmail IMAP SSL, read-only folder selection and BODY.PEEK; Node waits for results and tracks already-shown messages. Typical lookback is at least 30 minutes, at most one day, adjusted to agent start. Mail wait is bounded and reports no-reader/error separately.

Crucially the reader exposes **all recent mail in All Mail/Spam**, with bounded text/links, for the agent to pick the relevant verification. It is not restricted to the employer's sender/domain or just OTP digits. Those results are written locally. Read-only prevents mailbox mutation; it does not prevent unrelated message contents entering the agent context.

## Send, replay, outcome and Undo

1. Phone Send carries epoch, job number, reviewed hash and typed answers.
2. Mac dispatcher runs the owner-key data act, verifies sheet compatibility and writes grant with answer pairs/HMAC.
3. Send worker reuses the prepared slot/tab or `replay`s pages. Replay stops on new required questions or refusal; it does not silently answer a new form.
4. Worker calls `form grant` immediately before the final browser action. **That CLI checks grant existence; it is not itself a comprehensive HMAC/hash/live-page revalidation.** Mac `grant_ok` separately authenticates signed grants when choosing a resumed piece.
5. Final press is performed through browser tools; helper `press` intentionally refuses the submit control. The permission gap at raw browser tools is documented in the gap chapter.
6. Worker reads evidence and calls `outcome --sent`, `--refused` or `--unclear`. The mode says to limit/refine refused attempts; that is not one centralized exactly-once click counter.
7. `settleOutcome` distinguishes submitted, invalid and pending/unknown. Success records submitted evidence, ends steps, then `carryOut` saves run, removes grant and updates metadata status. A status-update error is reported separately, so run and status can diverge after partial completion.
8. Outcome without a grant is still recorded as `withoutSend`; this reports an unwanted real-world event, not permission to cause it.

Undo removes the grant and rechecks submitted/pending markers. Once a website action is in progress or a pending marker exists it may be too late. It cannot retract an application already received by an employer. The current raw-action boundary has a race between checking a grant and pressing the actual site control.
