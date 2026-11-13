# The companion contract

What the companion (`~/Desktop/morrow-mac`, `companion/companion.py` and `gate.py`) needs from this repo, and what it reads and writes here. The source is §2.4 of the build plan (`notes/decisions/job-search-build-plan.md`, not in git), checked against morrow-mac `main` at `70d3f88` and against `docs/relay-protocol.md` §5 (v9) in the Morrow repo (app-idea2) on November 3, 2026. Line numbers are not given: they move. The protocol with the phone lives there, not here.

The companion never reads or writes job files itself, with these exceptions: it stats a few files for change (below), reads the list of `data/jobs/*/run.json` mtimes, and unlinks `data/morrow/view.key` on a new epoch. Everything else is a command in the table.

## The root

| What | Where |
|---|---|
| Which folder | `--jobs <dir>`, else `MORROW_JOBS`, else `~/Desktop/job-search`. The folder's name is the place name |
| What the companion sets for every script | `JOB_SEARCH_ROOT=<root>`, cwd = the root, `node` found on the Mac |
| What a piece gets | `MORROW_PIECE` (prepare, fix, send, tidy, find), `MORROW_JOBS`, `MORROW_PLACE`, `MORROW_RUN` (one per run), `MORROW_JOB` (the number), `MORROW_GRANT` (words: `send`, `accounts`), `MORROW_GATE_DIR`, `MORROW_WORK` (for the gate), and `APPLY_CDP_PORT` / `APPLY_VIEW_PORT` for its Chrome slot |
| What the scripts read of those | `MORROW_PIECE`, `MORROW_RUN` (`form.mjs`), `APPLY_CDP_PORT`, `APPLY_VIEW_PORT`, `APPLY_PROFILE_DIR` (`lib/apply/browser.mjs`). Nothing here reads `MORROW_GRANT` or `MORROW_JOB` |

A Send is decided by the files, not by `MORROW_GRANT`: the `send` act writes `data/jobs/<n>/grant.json`, and the Send piece runs `form.mjs grant <n>` right before it presses the site's submit control itself, with its browser tools. Since October 29 nothing in this repo or the gate presses or blocks that control: `form.mjs` has no `submit`, and `account.mjs` runs for any piece. What keeps a Prepare or a Fix from pressing it is `modes/morrow.md`'s rule, and what the page did after a press is the agent's own report (`form.mjs outcome`): the companion's after-run look for a send went on October 29 (morrow-mac `d99b88d`).

## Change detection

The watcher stats these and, when one changes, re-reads the list:

- `data/jobs/.changed` (touched by every store write), `data/jobs/.epoch`
- `data/answers.json`, `data/people.tsv`, `data/memory.jsonl`, `data/morrow/closed.json`
- per open sheet, the newest mtime in `data/jobs/<n>/`; `data/jobs/*/run.json` mtimes since a run began

## Commands the companion runs

All as `node <script>` in the root, with the environment above.

| Companion needs | Command | Returns |
|---|---|---|
| The list | `scripts/apply/jobs.mjs list --work <file>` | `{at, epoch, jobs:[…], rule?, error?}`. `<file>` is the companion's `work.json`: `{"<n>": {state, line?, live?, since}}` for jobs in line or running |
| Sheets | `jobs.mjs sheet <n,n,…>` | a JSON list of sheets (protocol §5, "The sheet"), with people for every job; one unknown number fails the whole call, so the companion asks again one by one |
| Your answers | `jobs.mjs answers [--id <ask id>]` | the `answers` message |
| An act | `MORROW_ACT_KEY=<key> jobs.mjs do <kind> '<json>'` | `{ok, why?, …}`; an owner act without the key is `{ok: false, why: "Only the phone does that."}` |
| What is due | `jobs.mjs due` | `{closed, tidy, leave}` booleans |
| A daily is done | `jobs.mjs stamp <closed\|tidy\|leave>` | `{ok: true}` |
| Closed check | `scripts/apply/closed-check.mjs` | no model; writes `job.json` `closed` and `data/morrow/closed.json` |
| Leave pass | `bin/job.mjs leave --work <file>` | `<file>` is `leave.json`, a JSON list of the busy numbers (in line, running, or holding a Chrome). The pass skips them, and any job with `grant.json` or a pending submit |
| Pieces | `claude -p` with `modes/morrow.md` | see below |

### The list

Each job in `jobs`: `num`, `company`, `role`, `score`, `why`, `location`, `workMode`, `comp`, `posted`, `closes`, `url`, `site`, `report`, `resume`, `resumeName` (always null for now), `coverLetter`, `jd`, `wall`, `sheet` (hash), `steps`, `state`, `since`, plus `accountOk`, `fixing`, `walkedToSubmitAt`, `tabId` (which the companion once read from the run file itself), and state-specific fields (`applied`, `ask`, `line`, `live`, `fixed`, `unsure`, `closedWhy`, `sentAt`). An `ask` is `{id, words, site?, remember}`, plus `questions` on an `answer` ask, `unconfirmed` on a send whose outcome wasn't read, and `view` on a `robot` ask while the Mac is on a home network. The companion keeps the file names in `report`, `resume`, `coverLetter` and `jd` as the only files the phone may fetch.

States: `new`, `account`, `line`, `preparing`, `making`, `check`, `ready`, `sending`, `fixing`, the four ask kinds (`allow`, `robot`, `stuck`, `answer`: `ASK_KINDS` in `lib/jobs/store.mjs`), `dropped`, `closed`, `sent`. States end at `sent`. There is no `interview`, `turned-down`, `reply` or `stageAt`.

`epoch` is in every list. When it changes the companion drops `state.json` `slots`, `held`, `held8`, the sheet caches, `work.json` and `data/morrow/view.key`, logs one line and sends the new list; the phone starts Jobs over when it reads the new epoch.

### Acts

`jobs.mjs do` kinds (`ACT_KINDS` in `lib/jobs/acts.mjs`): `prepare`, `drop`, `put-back`, `confirm`, `send`, `undo`, `send-back`, `fix`, `fixed`, `allow`, `deny`, `did`, `retry`, `fix-them`, `answer`, `answered`, `agent-ask`, `looks-sent`, `sent-by-hand`, `find-people`, `found-person`, `find-done`.

Owner acts (`OWNER_ACTS`: `send`, `confirm`, `allow`) run only with the companion's key: it passes `MORROW_ACT_KEY` (64 hex characters) in the environment of `jobs.mjs do` and of nothing else, so an agent, or an older companion that does not pass it, is refused with `Only the phone does that.` and no grant is written. The `send` act's `grant.json` carries `mac`: lowercase hex HMAC-SHA256 with key = the UTF-8 bytes of the 64-hex string and message = `send <num> <sheet>` (the number as a plain integer, `sheet` the hash written beside it), so the companion can check that a grant came from its own Send. Test vector: key `'0'.repeat(64)`, num `7`, sheet `abc` → `9d436eb3f79ceb242a470c2c0dd52c2da6aafe10dd749c81b070dfe4603c1c4a` (`grantMac` in `lib/jobs/store.mjs`). `bin/job.mjs run` refuses a patch that sets `submitted` or `pendingSubmit`: those are `form.mjs`'s.

The companion runs them for the phone's messages (`prepare`, `drop`, `put-back`, `confirm`, `send`, `undo`, `send-back`, `allow`, `deny`, `did`, `retry`, `answer`, `answered`, `fix-them`, `find-people`, `sent-by-hand`, `agent-ask` for a stuck piece, `looks-sent` for a Prepare or Fix after which a page or your mail says the application went out (a send not confirmed, with why: I sent it or Retry), and `fixed` and `find-done` when a piece ends). Agents reach `fix`, `fixed`, `found-person` and `find-done` through `jobs.mjs fix|fixed|found|find-done`; their asks go through `form.mjs ask`. The acts that went with replies and writing (`stage`, `contacted`, `write-*`, `mail-stage`, `add-reply`) do not exist, and `sent-by-hand` plants no follow-up.

### Pieces

A piece is one fresh `claude -p` in the root. The companion cuts `modes/morrow.md` by its `## ` headings and gives the piece the opening, `How every piece runs` and its parts (`MODE_PARTS`):

| Piece | Headings |
|---|---|
| prepare | Apply |
| send | Apply |
| fix | Fix, Apply |
| tidy | Tidy |
| find | Find people |

A missing heading makes the companion log it and fail the piece at start. Keep these headings: `How every piece runs`, `Apply`, `Fix`, `Tidy`, `Find people`.

## The gate

`gate.py` holds a piece's hands off the root: no edit tool, no in-place edit, no redirect into the root outside `data/`, no git change. Inside `data/` it also holds `data/jobs/`, `data/people.tsv` and `data/memory.jsonl` (the scripts write those, one command at a time). Open folders: `data/morrow/mail/` and `.playwright-mcp/`. A piece's own Playwright browser passes unchecked (the job is the page), and nothing is always held since October 29: not `account.mjs`, not the submit control.

## The exchange folder: `data/morrow/`

| File | Written by | Read by |
|---|---|---|
| `daily.json` | `jobs.mjs stamp` | `jobs.mjs due` |
| `closed.json` | `closed-check.mjs` | the list, the companion's watcher |
| `view.key` | `lib/apply/phone.mjs` | the phone's live view; the companion removes it on a new epoch |
| `mail/<n>.want.json`, `mail/<n>.json` | `account.mjs mail` writes `.want.json`; `mailcodes.py` writes `<n>.json` (`{at, mails, error}`) | each the other |
| `gaps.md` | `form.mjs gap` | you |

## The apply Chrome

`lib/apply/browser.mjs` runs one Chrome per slot with a DevTools port (`APPLY_CDP_PORT`, 9333 by default). Its profile is `<root>/.apply-profile` (`.apply-profile-<port>` for another port), or `APPLY_PROFILE_DIR`. The profile holds your ATS sign-ins and is gitignored. Moving to a new root means copying it or setting `APPLY_PROFILE_DIR`.

## What is gone

The mail piece and daily, `followup-seed`, `deck.mjs`, `set-status.mjs --row`, `apply.mjs`, and the companion's direct reads of `apply-runs/<n>.json`. The companion runs none of them and reads no `data/apply-runs/`.

## Tests

The rig that runs the companion against a copy of this repo is `companion/tests/rig/` in morrow-mac (`python3 -m unittest discover -s companion`).
