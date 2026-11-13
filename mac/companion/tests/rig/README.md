# The Jobs rig

Runs the companion against a copy of job-search, with a fake `claude` and no browser, so Jobs can be
tried end to end without a real posting. job-search's own scripts do every read and write.

| File | What it is |
|---|---|
| `make_copy.py` | `git archive` of job-search HEAD into `<parent>/job-search` with its own `git init`, seeded with four fictional jobs (or `--data <dir>` copies a given `data/`, `--bare` leaves it empty). Never copies `.apply-profile*` or `data/duet`. |
| `fake_claude.py` | Stands in for `claude -p`: stream-json out, walks a piece with the root's scripts. |
| `fake-form.mjs` | Stands in for `form.mjs`: `begin`, `record`, `submit` with no page; `ask`, `grant`, `finish`, `stop`, `outcome` and the rest are the root's own `form.mjs`. |
| `integrity.py` | A hash of `data/jobs/` and the shared files (`answers.json`, `people.tsv`, `memory.jsonl`, `accounts.tsv`). |
| `../../test_rig.py` | The headless proof. |

## Headless

`python3 -m unittest discover -s companion` (or `-p test_rig.py`). Builds a rig root from `~/Desktop/job-search`
per test and drives the companion's objects directly; no relay, no simulator. Skipped without that checkout or node.

## With the app

Every command takes the rig's own `--home`; never run `pair`, `install` or `launchctl` against the default one.
`S` is a scratch folder outside the repos.

1. Rig root and the "before" hash:
   ```
   mkdir -p $S/desktop $S/work $S/morrow
   python3 companion/tests/rig/make_copy.py $S/copy
   python3 companion/tests/rig/integrity.py ~/Desktop/job-search $S/copy/job-search
   ```
2. Local relay: `cd relay && npm run dev` (port 8787).
3. The app on the simulator, with `-relay ws://localhost:8787` as a launch argument.
4. Pair a test home to the local relay, and paste the code into Settings → Your computer:
   ```
   python3 companion/companion.py pair --home $S/home --relay http://localhost:8787
   ```
5. The test companion (`MORROW_RIG=1` keeps it from starting any Chrome):
   ```
   RIG_DIR=$S/rig MORROW_RIG=1 APPLY_PROFILE_DIR=$S/copy/apply-profile \
   python3 companion/companion.py --home $S/home --workdir $S/work --desktop $S/desktop \
     --jobs $S/copy/job-search --claude "python3 $PWD/companion/tests/rig/fake_claude.py" \
     --morrow $S/morrow --relay ws://localhost:8787
   ```
6. Script the agent in `$S/rig/`:
   - `asks.json`: `{"2": ["allow", "<words>"]}`. Kinds: `allow`, `robot`, `stuck`. A third item names the piece
     (`["robot", "<words>", "send"]`); a list of lists gives several. Each is used once.
   - `hold-<n>` (an empty file): job n's Send waits before it presses, so Undo can be tried. Delete it to let it go.
   - `calls.jsonl` is the log of what the companion ran.
7. The Duet export runs after a submit but the copy has no `data/duet`, so it logs a warning and pushes nothing.

## After

- Stop only the test companion (its process or the task that runs it). Never touch the LaunchAgent.
- Nothing opens Chrome, so there are no tabs to close. If a robot view or any Chrome was opened by hand, close its tabs.
- Hash again; the real root's line must be what step 1 printed:
  `python3 companion/tests/rig/integrity.py ~/Desktop/job-search`
- Delete `$S`.

After a change to job-search, make a new copy; the rig does not follow the checkout.
