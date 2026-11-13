# Jobless People

A personal job-search and document-preparation system for **iPhone + Mac**. The original painted iPhone interface controls a Mac runner, shows live worker/stage progress, lists reviewed jobs and PDFs, and tracks applications the owner submits personally.

**Current mode: packets only.** Public discovery → fit evaluation → résumé/letter writing → PDF validation → independent content/visual review → organized folders. Employer account creation, login, form filling, uploads and submission remain disabled at the supported worker/helper boundaries. The owner applies personally with the exported PDFs. The one exception is the separate owner-invoked [Chrome helper](chrome-extension/README.md): after the owner clicks, it previews and fills selected fields from an editable local profile. It never navigates, uploads or submits.

The [mobile implementation](docs/pipeline/28-mobile-packet-implementation.md) records what is implemented, tested and deployed. The [pipeline notebook](docs/pipeline/README.md) and [new-Mac guide](docs/NEW-LAPTOP.md) describe the wider system. Older application/Send code is compatibility code, not the active product.

## Current features

- Original artwork, Marcellus/Mona Sans fonts, paper, painted controls, rows and custom pages preserved.
- Six exclusive tabs: Jobs (finalized reviewed résumé/letter pairs only), Applied, Rejection, Interview, Acceptance and Withdrawn. Research, preparation and failed reviews appear in run progress, not as job cards. Includes résumé/letter preview, human-named Save/share, and explicit manual tracking and notes.
- Run today’s search across the configured employers plus every hiring Y Combinator startup, Simplify's new-grad list and LinkedIn public jobs (NYC and US), over a 60-day window, ranked NYC → Bay Area → remote with startup/new-grad boosts. Every lead is verified on a public page before documents. Live recent worker/stage events, safe pause/cancel/retry, foreground reconnect and offline cache.
- One durable SQLite packet/tracking/run authority; phone, loopback Desktop tracker and paired [laptop web workspace](docs/pipeline/29-laptop-web-workspace.md) share records. The exported Desktop HTML/CSV remains an offline snapshot.
- Exact reviewed hashes, current evidence/policy/source checks, independent final-image review and separate owner approval.
- Historical PDFs used in a recorded application remain labeled historical; stale or incomplete documents cannot become current-ready by a status change.
- Supervised Mac service starts at login and restarts on failure. Run command deduplication, leases, input-bound checkpoints and process identity protect recovery.
- Authenticated encrypted internet relay in a separate personal account; private QR pairing requires the owner’s Pair tap.

The signed app is installed on the intended iPhone; the owner confirmed connection. Cellular testing was unavailable because the phone has no SIM. Wi-Fi is supported. FileVault remains on: availability before disk unlock is **not** established by the login service. Push notifications are not implemented; closing the phone does not stop the Mac, and reopening catches up.

## Repository

- `ios/`: original-design SwiftUI app, `com.joblesspeople.app`; typed packet model/outbox/cache and native PDF sharing. No model API credentials on the phone.
- `mac/companion/`: encrypted link, fixed packet CLI bridge and process supervision. Legacy application/browser/mail pieces remain blocked in packet mode.
- `mac/relay/`: Cloudflare Worker/Durable Object relay. Both configurations require gateway credentials (deploy `wrangler.personal.toml`); see its [setup notes](mac/relay/README.md).
- `web/`: end-to-end encrypted laptop browser client served by the relay.
- `chrome-extension/`: owner-invoked application helper (Manifest V3); profile exports stay outside Git.
- `jobs/`: discovery/evaluation/document libraries, packet authority, runner, loopback tracker and tests.
- `personal/owner/`: explicitly authorized original/revised applicant documents, evidence, research and reviewed packet sources. Runtime stores, credentials and bootstrap bundles remain excluded from Git.

No general chat, routines, calendar, wellness, outreach or people-search UI is added. Original upstream checkouts remain unchanged.

## Local setup and use

Use Node 24+, Python 3.11+, Chromium, Tectonic and macOS Swift/PDFKit. If `node`/`python3` on your PATH are older (macOS `/usr/bin/python3` is 3.9), prepend the newer ones, e.g. `export PATH="$HOME/.local/node-v26.13.0-darwin-arm64/bin:$HOME/.local/bin:$PATH"` and use `python3.13`. The configured model CLI must be authenticated; actual worker access is checked when a run starts. Do not use system Python3.9.

```sh
cd jobs
npm ci
cd ..
python3 personal/owner/install_pipeline.py --install
python3 personal/owner/packets/configure_mobile.py
# Revalidate/rebuild the reviewed manifest following personal/owner/packets/README.md.
node jobs/scripts/packets/mobile.mjs import --manifest YOUR_LOCAL_MANIFEST.json
node jobs/scripts/packets/mobile.mjs serve --port 8769
```

Open `http://127.0.0.1:8769/` for the synchronized Mac tracker. The listener is loopback-only. `~/Desktop/Job Applications/Live Tracker.webloc` is a convenience shortcut on this Mac; `index.html` in that folder is the older offline export.

Run `node jobs/scripts/packets/runner.mjs --watch` for the local coordinator. The companion supervises both processes when installed. Preview its exact configuration before installation:

```sh
python3 mac/companion/companion.py install --dry-run --jobs "$PWD/jobs"
python3 mac/companion/companion.py install --jobs "$PWD/jobs"
```

Grant additional macOS file access only when actual access checks show it is needed. The runtime pins approved inputs and keeps all state under ignored/private locations. SQLite backup, profile migration and one-executor rules are documented in the notebook/new-Mac guide. Never commit live stores or credentials to make setup easier.

## Relay and iPhone

Use your chosen personal Cloudflare account. A separate `XDG_CONFIG_HOME` preserves other Wrangler logins. Deploy the personal configuration and install `RELAY_ACCESS_ID`/`RELAY_ACCESS_SECRET` as Worker secrets through private stdin. The gateway is application-enforced service authentication, **not** a claim of a Cloudflare Access policy. Payloads remain end-to-end encrypted. Detailed setup is in [relay notes](mac/relay/README.md); no credentials belong in chat or source.

The private Mac companion setup holds relay/door/pairing values. A local QR opens `joblesspeople://pair?...` in the installed app and prefills the original settings page; the owner must tap Pair. The QR contains credentials—keep it private and remove it when finished.

Generate the Xcode project with `xcodegen generate --spec ios/project.yml` (install XcodeGen with `brew install xcodegen`; the `.xcodeproj` is generated, not committed). A fresh clone builds and passes the iPhone tests without any personal data. Use your developer team and install on the intended device. Optional `ios/Support/PacketBootstrap` resources are ignored real personal data; a generic clone can omit them. Original design rules are in `ios/AGENTS.md`.

## Sharing without personal data

`python3.13 tools/make_share_copy.py OUTPUT_DIR` builds a copy of the committed code without `personal/`, with the owner's name, contacts, school, employers, relay address and home path replaced, and verifies that no personal term remains. The terms are read from the private workspace at run time. Publish that copy as a separate repository with fresh history; this repository's history still contains the personal workspace.

## Verification

```sh
node jobs/tests/run.mjs
python3.13 -m unittest discover -s mac/companion
(cd mac/relay && npm test)
(cd chrome-extension && node --test tests/*.mjs)
xcodebuild test -project ios/JoblessPeople.xcodeproj -scheme JoblessPeople \
  -destination 'platform=iOS Simulator,name=Morrow Audit iPhone 17 Pro'
```

The workflow policy fails closed: only an explicit `{"mode":"applications"}` in `jobs/config/workflow-policy.json` enables the legacy application code, and a missing or invalid file means packets-only. See the [2026-11-13 audit](docs/pipeline/33-audit-hardening.md). Current machine results and exact inspection limits are in [mobile validation](docs/pipeline/mobile-implementation-validation.json). Tests do not establish semantic infallibility, proprietary ATS ranking, universal employer mobile support or interview outcomes. No employer application was submitted by this system.

Saved [external research](docs/research/README.md) covers 54 repositories and implementation comparisons; authored notes and approved personal documents remain versioned for future work.
