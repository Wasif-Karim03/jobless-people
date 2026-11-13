# Modes

`modes/` holds what agents read. A mode is a set of instructions for one kind of work; it says what to do and which `node bin/job.mjs` or `scripts/` commands to run. Rules are here; facts about you are in `modes/_profile.md`.

| File | For | Run by |
|---|---|---|
| `_shared.md` | Rules every mode reads first: the store rule, untrusted content, never submit, sources of truth, scoring, archetypes, Block G (posting legitimacy), never and always lists | every agent, before its own mode |
| `_writing.md` | How anything you send is written: resume bullets, letters, messages. Not evaluation reports | evaluate and resume agents |
| `_profile.md` | The person's facts and overrides of the defaults (target roles, location policy, bar, scoring notes, writing style, limits, resume and letter details). Gitignored; `_profile.example.md` is the shape | hunt agents, after `_shared.md` |
| `evaluate.md` | Score one posting: `job seen`, open and check it is live, blocks A to G, the report with its Machine Summary, then `job add` or `job forget` | an evaluate worker in a hunt |
| `evaluate-worker.md` | The prompt for one worker in the fan-out: its postings, the rules to work alone, the one-line reply | the main session starts one agent per batch (`docs/hunt.md`) |
| `resume.md` | Build one resume and letter for one job in `data/work/<n>/`, then `job file` | a resume agent in a hunt |
| `scan.md` | Run the scanner scripts, read the result, report | the main session |
| `onboard.md` | Set up a new person's own layer from their resume and an interview, then `scripts/onboard/check.mjs` | an agent, when someone says *onboard me* |
| `morrow.md` | Charter for Morrow's pieces: How every piece runs, Apply (Prepare and Send), Fix and Tidy. Never presses Submit outside a Send | the companion, one fresh `claude -p` per piece |

## Notes

- `modes/_profile.md` is gitignored and holds your facts: name, target roles, limits, writing style. It overrides the defaults in `_shared.md`. The tracked modes say "see `_profile.md`" and never carry a fact about you. `_brief.md`, `cv.md`, `voice-dna.md` and `config/profile.yml` are yours too, and not in git.
- The companion cuts `morrow.md` by its `## ` headings (`MODE_PARTS` in `companion.py`): a piece gets the opening, "How every piece runs" and its own parts. Renaming a heading there makes the piece fail to start, loudly (`docs/companion-contract.md`).
- No mode edits `cv.md`, `config/` or `modes/`. Writes to `data/jobs/`, `data/people.tsv` and `data/memory.jsonl` are `job` commands only.
- The researcher agent (`.claude/agents/researcher.md`, Sonnet) is the optional screening worker for a long `found.tsv`. It is an agent definition, not a mode.
