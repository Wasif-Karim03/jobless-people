# Continue on another Mac

This private repository contains the iPhone app, Mac companion/relay, job engine, tests, original design assets, research, implementation notes and the preserved original pipeline notebook. It is the owner's personal project. Personal applicant data and device credentials are deliberately separate from source control.

## Clone and orient

Authenticate to GitHub using your account on the new Mac, then:

```sh
git clone <this repository's clone URL>
cd jobless-people
```

If using GitHub CLI, `gh auth login` and `gh auth setup-git` configure the new laptop interactively. Never paste a token into source files or chat. The normal working branch is `main`; use a feature branch for new work and push commits so the other laptop can pull them.

Read these first:

1. [AGENTS.md](../AGENTS.md): product boundaries and safe development conventions.
2. [README.md](../README.md): project layout and application setup.
3. [Staged upgrades](pipeline/11-staged-upgrades.md): current implemented behavior and remaining limits.
4. [External research](research/README.md) and [comparison baseline](research/06-comparison-with-our-pipeline.md).
5. [Validation summary](pipeline/staged-validation.json): tests completed on the original Mac. These are historical results, not an automatic pass on this laptop.

Paths under `~/` in historical notes identify the original workspace. They are not the new installation path. Runtime paths derive from the checkout and `JOB_SEARCH_ROOT`; do not recreate that user's home directory.

## Install dependencies locally

Use Node **24+** and Python **3.11+** for the documented workflow. Put Node on PATH, including when launching the companion; invoking an absolute Node binary does not set subprocess PATH. The Mac companion uses Python's standard library. It does not need a pip requirements file.

The workflow also uses signed-in Claude Code, Google Chrome, and Tectonic or pdflatex for resume compilation. PDF validation uses pdftotext or the local macOS Swift/PDFKit helper. The iPhone target needs Xcode and XcodeGen; the last build used Xcode 27. Cloudflare CLI dependencies are pinned in the relay lockfile.

```sh
cd jobs
npm ci
cd ../mac/relay
npm ci
cd ../..
```

The job engine's postinstall downloads Playwright Chromium. No npm dependencies, browser profiles, build products or generated Xcode projects are stored in Git.

For the iPhone:

```sh
xcodegen generate --spec ios/project.yml
open ios/JoblessPeople.xcodeproj
```

Select your own Apple development team in Xcode before running on a device. Signing settings/provisioning are local; a freshly generated project does not inherit the original Mac's signing configuration. Preserve the original Jobs design.

## What needs a separate private setup

The following are intentionally absent from Git:

- `jobs/config/profile.yml`, `cv-facts.json`, `portals.local.yml`, optional `story-bank.json`.
- `jobs/cv.md`, `article-digest.md`, `voice-dna.md`, `modes/_profile.md` and other private profile files.
- `jobs/data/`: real jobs, application answers, documents, history, scan state and local grants/verifier state.
- `~/.jobless-people/`: pairing secret, relay/Access settings and companion state.
- macOS Keychain passwords, mail credentials, browser sessions and developer signing material.

The initial app push did not contain a real personal profile. the owner has since explicitly authorized storing his original PDFs, rewritten resumes and profile analysis under personal/owner (owner-only, not in this copy) in this private repository. Those documents are available on a clone; they are not automatically installed as approved runtime facts. Use `jobs/modes/onboard.md` for the runtime configuration after factual review. Do not substitute example facts or commit credentials/live application stores to make setup easier.

When moving actual data later, stop the old companion and transfer the private state using your own encrypted backup/transfer separately from Git. Use one active Mac executor for a given application store; Git is not a synchronization or conflict-resolution mechanism for live jobs. Browser sessions/Keychain/signing may need fresh login/setup. Pair the new Mac using the root README workflow; do not start two executors against the same store or assume an old Send grant is portable.

## Install the approved personal baseline

After `cd jobs && npm ci`, use Node 24+ and Python 3.11+ (`python3.13` if the system `python3` is 3.9):

```sh
python3.13 personal/owner/install_pipeline.py --install   # writes the ignored cv.md, profile.yml, cv-facts.json, portals.local.yml, modes/_profile.md
python3.13 personal/owner/install_pipeline.py --check
python3.13 personal/owner/packets/configure_mobile.py        # pins runner inputs; rerun after moving the checkout
```

The installer refuses to run if an approved input changed; record owner approval in `personal/owner/pipeline-approval.json` first. `jobs/modes/onboard.md` is for a new user with no approved baseline.

## Validate the new machine

```sh
cd jobs
node scripts/pipeline/preflight.mjs
node tests/run.mjs
cd ../mac
python3 -m unittest discover -s companion
cd relay
npm test
```

The active `packets_only` mode needs personal configuration and document tools; pairing and Claude worker access are not required for local export. After installing the personal baseline, follow `personal/owner/packets/README.md` to revalidate the reviewed documents and rebuild the offline tracker. The packet-native phone workflow is now implemented; follow [mobile setup](pipeline/28-mobile-packet-implementation.md) for the canonical store, runner, personal relay and device pairing. Automated employer interactions remain disabled by the workflow policy. Local fixtures do not log into accounts or submit real applications. For iPhone tests, use an available simulator listed by Xcode; the simulator ID in old logs belongs to the original Mac. Deployment, pairing and login-agent installation are separate deliberate setup actions.

## Restore optional research caches

All authored notes, metadata, pinned source links and the original notebook archive are included. Downloaded implementation caches are excluded to avoid duplicating third-party code. Recreate them from pinned public commits:

```sh
python3 tools/restore_research_sources.py
python3 tools/validate_repo_research.py
```

This downloads the 91 selected files and verifies their saved Git blob IDs. It does not install or execute downloaded code. If a public source disappears, the authored notes, evidence links/hashes and metadata remain available. `python3 tools/restore_research_sources.py --check` verifies an existing cache without network access.

The original notebook is in `research/snapshots/pipeline-2026-11-09.tar.gz`; its SHA-256 is recorded in [preserved-research.json](research/preserved-research.json). Local build logs/screenshots under `checks/` are excluded; the tracked validation summary records their original results and checksums. Regenerating source navigation or checking docs does not require rerunning the app:

```sh
python3 tools/index_pipeline.py
python3 tools/validate_pipeline.py
```

## Tailored résumé PDFs

After installing Node and the approved personal baseline, run `python3 tools/install_tectonic.py --install` and ensure `~/.local/bin` is on PATH. This installs pinned official Tectonic user-locally with a release digest check. Reproduce the three tailored PDF checks (owner-only, not in this copy); manifests must be regenerated on the new laptop. The original reviewed résumé models remain the facts source, and test PDFs are not automatic application approvals.


Current owner scope: [local packets](pipeline/22-local-packets.md). Apply manually; do not enable employer account/form/submission automation while migrating this checkout.

## Mobile packet runner

After installing the approved baseline, run `python3 personal/owner/packets/configure_mobile.py` to pin this checkout’s inputs. Import the validated packet manifest through `jobs/scripts/packets/mobile.mjs import --manifest ...`. The canonical packet/tracking SQLite database and immutable assets live in ignored `jobs/data/packets/`; transfer/backup them separately from Git. Never run two Mac executors on the same store. Old browser notes require explicit tracking JSON import rather than an assumed sync.

Use the new [packet-native mobile runbook](pipeline/28-mobile-packet-implementation.md), not legacy Prepare/Send actions. FileVault/pre-login recovery, signing, pairing credentials and the personal Cloudflare login are separate setup. A cloned source tree does not inherit a deployed service, unlocked Keychain, signed phone app or current PDF proofs. Optional bootstrap bundles under `ios/Support/PacketBootstrap` are private and excluded.
